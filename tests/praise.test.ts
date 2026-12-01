import { describe, expect, it } from 'vitest';
import { ABANDON_TITLE, LOSS_TITLE, WIN_TITLES, nextReward, performanceLine, resultTitle, type MatchSummary } from '../src/game/praise';
import { newStats } from '../src/match/player';

const sum = (o: Partial<MatchSummary> = {}, me: Partial<ReturnType<typeof newStats>> = {}, them: Partial<ReturnType<typeof newStats>> = {}): MatchSummary => ({
  won: true,
  abandoned: false,
  score: '3-1',
  longestRally: 5,
  opponent: 'Inès',
  ...o,
  me: { ...newStats(), points: 14, ...me },
  them: { ...newStats(), points: 9, ...them },
});

describe('bilan : titres de victoire', () => {
  it('8 titres distincts, qui varient d’un match à l’autre', () => {
    expect(new Set(WIN_TITLES).size).toBe(8);
    const seen = new Set<string>();
    for (let a = 0; a < 4; a++) for (let p = 8; p < 20; p++) seen.add(resultTitle(sum({ score: `3-${a}`, longestRally: p }, { points: p + a })));
    expect(seen.size).toBeGreaterThanOrEqual(6);
    for (const t of seen) expect(WIN_TITLES).toContain(t);
  });
  it('le même match donne toujours le même titre (pas de hasard caché)', () => {
    expect(resultTitle(sum())).toBe(resultTitle(sum()));
  });
  it('défaite et abandon ont leur propre titre, court', () => {
    expect(resultTitle(sum({ won: false }))).toBe(LOSS_TITLE);
    expect(resultTitle(sum({ won: false, abandoned: true }))).toBe(ABANDON_TITLE);
  });
});

describe('bilan : la phrase nomme la performance', () => {
  it('victoire : sans jeu perdu, aces, coups gagnants, frappes parfaites, long échange', () => {
    expect(performanceLine(sum({ score: '3-0' }))).toBe('Pas un seul jeu laissé à Inès.');
    expect(performanceLine(sum({}, { aces: 4 }))).toBe('4 aces : votre service a fait la loi.');
    expect(performanceLine(sum({}, { winners: 5 }))).toBe('5 coups gagnants : vous avez dicté l’échange.');
    expect(performanceLine(sum({}, { perfects: 6 }))).toContain('6 frappes parfaites');
    expect(performanceLine(sum({ longestRally: 14 }))).toContain('14 frappes');
    expect(performanceLine(sum())).toBe('14 points gagnés contre 9 face à Inès.');
  });
  it('défaite : la cause principale et la règle pour y remédier', () => {
    const lost = { won: false, score: '1-3' };
    expect(performanceLine(sum(lost, { errors: 7 }, { winners: 2 }))).toBe('7 fautes directes : préparez la frappe plus tôt, la balle part plus droit.');
    expect(performanceLine(sum(lost, { doubleFaults: 3, errors: 4 }))).toContain('servez lifté (Lob)');
    expect(performanceLine(sum(lost, { errors: 1 }, { winners: 5, aces: 2 }))).toBe('7 coups gagnants pour Inès : restez au centre et préparez tôt pour les rattraper.');
    expect(performanceLine(sum(lost))).toContain('Inès a fait la différence');
    expect(performanceLine(sum(lost, { doubleFaults: 1, errors: 1 }, { winners: 1 }))).toContain('faute directe');
  });
  it('abandon : dit ce qu’il compte', () => {
    expect(performanceLine(sum({ won: false, abandoned: true }))).toContain('compte comme une défaite');
  });
});

describe('bilan : la suite, montrée en dernier', () => {
  it('match rapide : carrière après le premier match, niveau suivant, revanche', () => {
    expect(nextReward({ kind: 'quick', won: true, firstMatch: true, nextLevel: 'Redoutable', duo: false })).toContain('la Carrière');
    expect(nextReward({ kind: 'quick', won: true, firstMatch: false, nextLevel: 'Redoutable', duo: false })).toBe('Prochain défi : un adversaire de niveau « Redoutable ».');
    expect(nextReward({ kind: 'quick', won: true, firstMatch: false, nextLevel: null, duo: false })).toContain('Couronne Solaire');
    expect(nextReward({ kind: 'quick', won: false, firstMatch: false, nextLevel: 'Costaud', duo: false })).toContain('Revanche en un toucher');
    expect(nextReward({ kind: 'quick', won: true, firstMatch: false, nextLevel: null, duo: true })).toContain('Revanche');
  });
  it('carrière : prochain tour, titre, et l’expérience qui manque pour le niveau suivant', () => {
    expect(nextReward({ kind: 'career', won: true, title: false, nextRound: 'Demi-finale', xpToNext: 80, nextLevel: 3 })).toBe('Prochain tour : Demi-finale. Encore 80 XP pour le niveau 3.');
    expect(nextReward({ kind: 'career', won: true, title: true, nextRound: null, xpToNext: 10, nextLevel: 5 })).toBe('Titre en poche ! Encore 10 XP pour le niveau 5.');
    expect(nextReward({ kind: 'career', won: false, title: false, nextRound: null, xpToNext: 40, nextLevel: 2 })).toBe('Encore 40 XP pour le niveau 2.');
    expect(nextReward({ kind: 'career', won: false, title: false, nextRound: null, xpToNext: 0, nextLevel: null })).toBe('Niveau maximum atteint.');
  });
  it('défi : ce qui manque pour la médaille suivante', () => {
    expect(nextReward({ kind: 'drill', score: 2, medal: 0, thresholds: [3, 5, 8] })).toBe('Encore 1 pour la médaille de bronze.');
    expect(nextReward({ kind: 'drill', score: 6, medal: 2, thresholds: [3, 5, 8] })).toBe('Encore 2 pour la médaille d’or.');
    expect(nextReward({ kind: 'drill', score: 9, medal: 3, thresholds: [3, 5, 8] })).toContain('record à battre est de 9');
  });
});
