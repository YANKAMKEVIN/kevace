import { describe, expect, it } from 'vitest';
import { closeEvent, currentEvent, entryStatus, myMatch, myRank, newCareer, opponentId, opponentSkill, recordMatch, skipEvent, startEvent, type MatchReport } from '../src/career/career';
import { CALENDAR, TIER_POINTS } from '../src/career/calendar';
import { addXp, allocate, allocCap, buy, effectiveStats, equip, xpForLevel } from '../src/career/progression';
import { checkAchievements } from '../src/career/achievements';
import { generateTour, rankingOrder } from '../src/career/tour';
import { winProbability } from '../src/career/quicksim';
import { YOU } from '../src/career/types';
import { defForTour } from '../src/data/tourDef';
import { PLAYERS, playerById } from '../src/data/players';

const rep = (won: boolean): MatchReport => ({ won, score: won ? '4-2' : '2-4', gamesWon: won ? 4 : 2, aces: 1, winners: 3, specials: 1, perfects: 2, longestRally: 9, fastestServe: 190 });

describe('circuit', () => {
  it('31 adversaires uniques, les 7 autres héros inclus', () => {
    const t = generateTour('kev', 1);
    expect(t.length).toBe(31);
    expect(new Set(t.map((p) => p.id)).size).toBe(31);
    expect(new Set(t.map((p) => p.name)).size).toBe(31);
    expect(t.filter((p) => p.defId).length).toBe(7);
    expect(t.some((p) => p.defId === 'kev')).toBe(false);
  });

  it('classement trié par points avec le joueur', () => {
    const c = newCareer('mira', 'normal', 5);
    const order = rankingOrder(c.tour, c.points);
    expect(order.length).toBe(32);
    for (let i = 1; i < order.length; i++) expect(order[i - 1]!.points).toBeGreaterThanOrEqual(order[i]!.points);
    expect(myRank(c)).toBeGreaterThan(20);
  });

  it('les joueurs générés ont une apparence stable', () => {
    const c = newCareer('kev', 'normal', 5);
    const gen = c.tour.find((p) => !p.defId)!;
    expect(defForTour(gen)).toEqual(defForTour(gen));
    expect(defForTour(c.tour.find((p) => p.defId === 'axel')!).id).toBe('axel');
  });

  it('probabilité de victoire monotone', () => {
    expect(winProbability(1, 0.5)).toBeGreaterThan(0.9);
    expect(winProbability(0.5, 0.5)).toBeCloseTo(0.5);
  });
});

describe('tournois', () => {
  it('premier tournoi : entrée directe en Challenger, tableau de 8', () => {
    const c = newCareer('kev', 'normal', 3);
    expect(entryStatus(c)).toBe('direct');
    const run = startEvent(c)!;
    expect(run.rounds[0]!.length).toBe(4);
    const ids = run.rounds[0]!.flatMap((m) => [m.a, m.b]);
    expect(new Set(ids).size).toBe(8);
    expect(ids).toContain(YOU);
    expect(myMatch(c)!.round).toBe('quart');
  });

  it('trois victoires : titre, points et pièces', () => {
    const c = newCareer('kev', 'normal', 3);
    startEvent(c);
    const pts0 = c.points;
    const coins0 = c.coins;
    let o = recordMatch(c, rep(true));
    expect(myMatch(c)!.round).toBe('demi');
    o = recordMatch(c, rep(true));
    expect(myMatch(c)!.round).toBe('finale');
    o = recordMatch(c, rep(true));
    expect(o.title).toBe(true);
    expect(o.eventOver).toBe(true);
    expect(c.points - pts0).toBe(TIER_POINTS.challenger[3]);
    expect(c.coins).toBeGreaterThan(coins0);
    expect(c.totals.titles).toBe(1);
    expect(c.achievements).toContain('titre');
    closeEvent(c);
    expect(c.week).toBe(1);
    expect(c.run).toBeNull();
  });

  it('défaite en quart : le tableau est complété avec un vainqueur', () => {
    const c = newCareer('kev', 'normal', 9);
    startEvent(c);
    const o = recordMatch(c, rep(false));
    expect(o.eventOver).toBe(true);
    expect(c.run!.champion).not.toBeNull();
    expect(c.run!.champion).not.toBe(YOU);
    expect(c.run!.rounds.length).toBe(3);
    expect(c.results.at(-1)!.reached).toBe('quart');
  });

  it('qualifications pour un Majeur quand le classement est trop bas', () => {
    const c = newCareer('kev', 'normal', 11);
    c.week = CALENDAR.findIndex((e) => e.tier === 'majeur');
    expect(entryStatus(c)).toBe('qualif');
    startEvent(c);
    expect(myMatch(c)!.round).toBe('qualif');
    recordMatch(c, rep(true));
    expect(myMatch(c)!.round).toBe('quart');
  });

  it('défaite en qualifications : le qualifié prend la place', () => {
    const c = newCareer('kev', 'normal', 12);
    c.week = CALENDAR.findIndex((e) => e.tier === 'majeur');
    startEvent(c);
    const opp = opponentId(c)!;
    recordMatch(c, rep(false));
    const ids = c.run!.rounds[0]!.flatMap((m) => [m.a, m.b]);
    expect(ids).not.toContain(YOU);
    expect(ids).toContain(opp);
    expect(c.run!.champion).toBeTruthy();
    expect(c.results.at(-1)!.reached).toBe('qualif');
  });

  it('Couronne refusée hors top 8 : on suit depuis les tribunes', () => {
    const c = newCareer('kev', 'normal', 13);
    c.week = CALENDAR.length - 1;
    expect(entryStatus(c)).toBe('refus');
    expect(startEvent(c)).toBeNull();
    const season = c.season;
    skipEvent(c);
    expect(c.season).toBe(season + 1);
    expect(c.week).toBe(0);
  });

  it('fin de saison : les points sont réduits', () => {
    const c = newCareer('kev', 'normal', 14);
    c.points = 1000;
    c.week = CALENDAR.length - 1;
    skipEvent(c);
    expect(c.points).toBe(450);
  });

  it('les adversaires se renforcent en finale et avec la difficulté', () => {
    const c = newCareer('kev', 'normal', 15);
    const id = c.tour[10]!.id;
    expect(opponentSkill(c, id, 'finale')).toBeGreaterThan(opponentSkill(c, id, 'quart'));
    const hard = newCareer('kev', 'legende', 15);
    expect(opponentSkill(hard, id, 'quart')).toBeGreaterThan(opponentSkill(c, id, 'quart'));
  });

  it('enregistrer un match sans tournoi lève une erreur', () => {
    const c = newCareer('kev', 'normal', 16);
    expect(() => recordMatch(c, rep(true))).toThrow();
  });

  it('chaque étape du calendrier existe et désigne un court', () => {
    const c = newCareer('kev', 'normal', 17);
    for (let i = 0; i < CALENDAR.length; i++) {
      c.week = i;
      expect(currentEvent(c).venueId).toBeTruthy();
    }
  });
});

describe('progression', () => {
  it('niveaux et points de statistiques', () => {
    const c = newCareer('kev', 'normal', 1);
    const gained = addXp(c, xpForLevel(1) + xpForLevel(2));
    expect(gained).toBe(2);
    expect(c.level).toBe(3);
    expect(c.statPoints).toBe(4);
  });

  it('répartition plafonnée à 10', () => {
    const c = newCareer('axel', 'normal', 1);
    c.statPoints = 10;
    expect(allocCap(c, 'serve')).toBe(0);
    expect(allocate(c, 'serve')).toBe(false);
    expect(allocate(c, 'speed')).toBe(true);
    expect(effectiveStats(c).speed).toBe(playerById('axel').stats.speed + 1);
  });

  it('boutique : achat, équipement et bonus', () => {
    const c = newCareer('kev', 'normal', 1);
    expect(buy(c, 'raq-2').ok).toBe(false);
    c.coins = 2000;
    expect(buy(c, 'raq-2').ok).toBe(true);
    expect(buy(c, 'raq-2').ok).toBe(false);
    expect(effectiveStats(c).power).toBe(7);
    expect(buy(c, 'raq-1').ok).toBe(true);
    expect(c.equipped.raquette).toBe('raq-1');
    expect(equip(c, 'raq-2')).toBe(true);
    expect(equip(c, 'cor-3')).toBe(false);
  });

  it('succès débloqués une seule fois', () => {
    const c = newCareer('kev', 'normal', 1);
    c.totals.wins = 10;
    const first = checkAchievements(c);
    expect(first).toContain('Habitué');
    expect(checkAchievements(c)).toEqual([]);
  });

  it('tous les héros peuvent démarrer une carrière', () => {
    for (const p of PLAYERS) expect(newCareer(p.id, 'facile', 2).playerId).toBe(p.id);
    expect(() => newCareer('inconnu', 'normal', 1)).toThrow();
  });
});
