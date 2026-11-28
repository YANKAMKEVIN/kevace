/**
 * Parcours complet simulé : une carrière entière sur deux saisons, chaque match du
 * joueur étant réellement joué par le moteur (le joueur piloté par l'IA à pleine
 * habileté), avec sauvegarde / rechargement à chaque étape.
 */
import { describe, expect, it } from 'vitest';
import { MatchEngine } from '../src/match/engine';
import { aiIntent, newBrain } from '../src/match/ai';
import { closeEvent, currentEvent, entryStatus, myMatch, newCareer, opponentId, opponentSkill, opponentStats, recordMatch, skipEvent, startEvent, tourById } from '../src/career/career';
import { allocate, buy, effectiveStats, GEAR } from '../src/career/progression';
import { playerById, STAT_KEYS } from '../src/data/players';
import { defForTour } from '../src/data/tourDef';
import { SaveStore, memoryStorage, newSave } from '../src/save/save';
import { scoreStringOf } from './score';

describe('parcours complet', () => {
  it('deux saisons de carrière jouées de bout en bout', () => {
    const store = new SaveStore(memoryStorage());
    let save = newSave(newCareer('lenny', 'facile', 2026));
    store.write(0, save);
    let matches = 0;
    let seed = 1;
    while (save.career.season < 3) {
      const c = save.career;
      if (entryStatus(c) === 'refus') skipEvent(c);
      else {
        startEvent(c);
        while (myMatch(c)) {
          const mm = myMatch(c)!;
          const opp = opponentId(c)!;
          const me = playerById(c.playerId);
          const eng = new MatchEngine({
            players: [
              { def: me, stats: effectiveStats(c), skill: 1.05, human: false },
              { def: defForTour(tourById(c, opp)!), stats: opponentStats(c, opp), skill: opponentSkill(c, opp, mm.round), human: false },
            ],
            venueId: currentEvent(c).venueId,
            format: { setsToWin: 1, games: 2, decisivePoint: true },
            seed: seed++,
          });
          const br = [newBrain(0, seed), newBrain(1, seed + 7)] as const;
          for (let i = 0; i < 120 * 3600 && !eng.over; i++) {
            eng.step([aiIntent(br[0], eng), aiIntent(br[1], eng)]);
            eng.drain();
          }
          expect(eng.over).toBe(true);
          const p = eng.players[0].st;
          recordMatch(c, {
            won: eng.score.winner === 0,
            score: scoreStringOf(eng),
            gamesWon: eng.score.history.reduce((a, h) => a + h[0], 0),
            aces: p.aces,
            winners: p.winners,
            specials: p.specials,
            perfects: p.perfects,
            longestRally: eng.longestRally,
            fastestServe: p.maxServe * 6.3,
          });
          matches++;
        }
        closeEvent(c);
      }
      // Progression entre deux tournois : on dépense points et pièces.
      for (const k of STAT_KEYS) while (c.statPoints > 0 && allocate(c, k));
      for (const g of GEAR) if (c.coins >= g.price && !c.owned.includes(g.id)) buy(c, g.id);
      store.write(0, save);
      save = store.read(0).data!;
    }
    const c = save.career;
    expect(matches).toBeGreaterThan(10);
    expect(c.season).toBe(3);
    expect(c.results.length).toBe(18);
    expect(c.totals.matches).toBe(matches);
    expect(c.level).toBeGreaterThan(1);
    expect(c.news.length).toBeGreaterThan(5);
  }, 300000);
});
