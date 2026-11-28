import { describe, expect, it } from 'vitest';
import { awardPoint, isPointFor, newScore, pointLabel, pressureLabel, scoreCall, serveSide, tiebreakTarget, type MatchFormat, type Side } from '../src/match/scoring';

const F6: MatchFormat = { setsToWin: 1, games: 6, decisivePoint: false };
const F4: MatchFormat = { setsToWin: 1, games: 4, decisivePoint: false };
const BO3: MatchFormat = { setsToWin: 2, games: 2, decisivePoint: false };

function play(s: ReturnType<typeof newScore>, seq: string): void {
  for (const c of seq) awardPoint(s, c === 'a' ? 0 : 1);
}
const game = (who: Side): string => (who === 0 ? 'aaaa' : 'bbbb');

describe('comptage des points', () => {
  it('suit 0, 15, 30, 40', () => {
    const s = newScore(F6);
    expect(pointLabel(s, 0)).toBe('0');
    play(s, 'a');
    expect(pointLabel(s, 0)).toBe('15');
    play(s, 'a');
    expect(pointLabel(s, 0)).toBe('30');
    play(s, 'a');
    expect(pointLabel(s, 0)).toBe('40');
    expect(scoreCall(s)).toBe('40 – 0');
  });

  it('jeu blanc', () => {
    const s = newScore(F6);
    expect(awardPoint(s, 0)).toBe('point');
    play(s, 'aa');
    expect(awardPoint(s, 0)).toBe('game');
    expect(s.games).toEqual([1, 0]);
    expect(s.points).toEqual([0, 0]);
  });

  it('égalité et avantage', () => {
    const s = newScore(F6);
    play(s, 'aaabbb');
    expect(scoreCall(s)).toBe('Égalité');
    play(s, 'a');
    expect(pointLabel(s, 0)).toBe('AV');
    expect(scoreCall(s)).toBe('Avantage service');
    play(s, 'b');
    expect(scoreCall(s)).toBe('Égalité');
    play(s, 'b');
    expect(scoreCall(s)).toBe('Avantage retour');
    expect(awardPoint(s, 1)).toBe('game');
    expect(s.games).toEqual([0, 1]);
  });

  it('les égalités répétées ne font pas déborder le compteur', () => {
    const s = newScore(F6);
    play(s, 'aaabbb');
    for (let i = 0; i < 20; i++) play(s, 'ab');
    expect(s.points[0]).toBeLessThanOrEqual(4);
    expect(scoreCall(s)).toBe('Égalité');
  });

  it('point décisif à 40-40', () => {
    const s = newScore({ ...F6, decisivePoint: true });
    play(s, 'aaabbb');
    expect(scoreCall(s)).toBe('Point décisif');
    expect(awardPoint(s, 1)).toBe('game');
  });

  it('partout', () => {
    const s = newScore(F6);
    play(s, 'ab');
    expect(scoreCall(s)).toBe('15 partout');
  });
});

describe('jeux, sets et service', () => {
  it('le service alterne à chaque jeu', () => {
    const s = newScore(F6, 0);
    expect(s.server).toBe(0);
    play(s, game(0));
    expect(s.server).toBe(1);
    play(s, game(1));
    expect(s.server).toBe(0);
  });

  it('côté de service : droite à pair, gauche à impair', () => {
    const s = newScore(F6);
    expect(serveSide(s)).toBe('droite');
    play(s, 'a');
    expect(serveSide(s)).toBe('gauche');
    play(s, 'b');
    expect(serveSide(s)).toBe('droite');
  });

  it('set gagné 6-0', () => {
    const s = newScore(F6);
    let ev = '';
    for (let i = 0; i < 6; i++) for (let k = 0; k < 4; k++) ev = awardPoint(s, 0);
    expect(ev).toBe('match');
    expect(s.winner).toBe(0);
    expect(s.history).toEqual([[6, 0]]);
  });

  it('il faut deux jeux d’écart : 7-5', () => {
    const s = newScore(F6);
    for (let i = 0; i < 5; i++) play(s, game(0) + game(1));
    expect(s.games).toEqual([5, 5]);
    play(s, game(0));
    expect(s.winner).toBe(-1);
    play(s, game(0));
    expect(s.winner).toBe(0);
    expect(s.history[0]).toEqual([7, 5]);
  });

  it('jeu décisif à 6-6 jusqu’à 7 avec deux points d’écart', () => {
    const s = newScore(F6);
    for (let i = 0; i < 6; i++) play(s, game(0) + game(1));
    expect(s.tiebreak).toBe(true);
    play(s, 'aaaaaabbbbbb');
    expect(s.tiebreak).toBe(true);
    play(s, 'ab');
    expect(s.winner).toBe(-1);
    play(s, 'aa');
    expect(s.winner).toBe(0);
    expect(s.history[0]).toEqual([7, 6]);
  });

  it('alternance du service dans le jeu décisif (1 puis 2 par 2)', () => {
    const s = newScore(F4, 0);
    for (let i = 0; i < 4; i++) play(s, game(0) + game(1));
    expect(s.tiebreak).toBe(true);
    const first = s.server;
    const seq: Side[] = [];
    for (let i = 0; i < 5; i++) {
      seq.push(s.server);
      awardPoint(s, i % 2 === 0 ? 0 : 1);
    }
    const o = first === 0 ? 1 : 0;
    expect(seq).toEqual([first, o, o, first, first]);
  });

  it('jeu décisif court à 5 pour les formats de 2 ou 3 jeux', () => {
    expect(tiebreakTarget({ setsToWin: 1, games: 2, decisivePoint: false })).toBe(5);
    expect(tiebreakTarget(F6)).toBe(7);
  });

  it('deux sets gagnants', () => {
    const s = newScore(BO3);
    play(s, game(0) + game(1).replace(/b/g, 'a'));
    expect(s.sets).toEqual([1, 0]);
    expect(s.winner).toBe(-1);
    play(s, 'bbbbbbbb');
    expect(s.sets).toEqual([1, 1]);
    play(s, 'aaaaaaaa');
    expect(s.winner).toBe(0);
    expect(s.history.length).toBe(3);
  });

  it('plus aucun point après la fin du match', () => {
    const s = newScore({ setsToWin: 1, games: 2, decisivePoint: true });
    play(s, 'aaaaaaaa');
    expect(s.winner).toBe(0);
    expect(awardPoint(s, 1)).toBe('match');
    expect(s.sets).toEqual([1, 0]);
  });
});

describe('moments de pression', () => {
  it('balle de break', () => {
    const s = newScore(F6, 0);
    play(s, 'bbb');
    expect(isPointFor(s, 1)).toBe(true);
    expect(pressureLabel(s)).toBe('Balle de break');
  });
  it('balle de set et de match', () => {
    const s = newScore({ setsToWin: 2, games: 2, decisivePoint: false });
    play(s, 'aaaa');
    play(s, 'aaa');
    expect(pressureLabel(s)).toBe('Balle de set');
    play(s, 'a');
    play(s, 'aaaa');
    play(s, 'aaa');
    expect(pressureLabel(s)).toBe('Balle de match');
  });
});
