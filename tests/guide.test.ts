import { describe, expect, it } from 'vitest';
import { guideStep, isFirstGesture, needsGuide } from '../src/match/guide';
import { IDLE, type Intent, type MatchEvent } from '../src/match/types';
import { DT } from '../src/match/constants';
import { aiMatch } from './helpers';
import { titleMenu, latestSlot } from '../src/game/accueil';

const press: Intent = { ...IDLE, press: 'lift', hold: true };

describe('premier geste guidé', () => {
  it('désigne Frappe pour lancer, puis pour servir, et s’arrête à la première frappe', () => {
    const eng = aiMatch('kev', 'ines', { firstServer: 0 });
    const view = () => ({ phase: eng.phase, server: eng.score.server, hitter: eng.ball.hitter });
    expect(guideStep(view(), false, true)).toMatchObject({ kind: 'lancer', target: 'lift', text: 'Touche Frappe : tu lances la balle' });
    for (let i = 0; i < 50; i++) eng.step([IDLE, IDLE]);
    eng.step([press, IDLE]);
    expect(eng.phase).toBe('toss');
    expect(guideStep(view(), false, true)?.kind).toBe('servir');
    expect(guideStep(view(), false, false)?.text).toContain('Encore J');
    eng.drain();
    for (let i = 0; i < 30; i++) eng.step([IDLE, IDLE]);
    eng.step([press, IDLE]);
    const events = eng.drain();
    expect(events.some((e) => isFirstGesture(e))).toBe(true);
    expect(eng.phase).toBe('rally');
    // La balle part chez l'adversaire : rien à désigner pour l'instant.
    expect(guideStep(view(), false, true)).toBeNull();
  });
  it('au retour de service, la main dit de préparer la frappe avant l’arrivée de la balle', () => {
    expect(guideStep({ phase: 'serve', server: 1, hitter: -1 }, false, true)?.kind).toBe('preparer');
    expect(guideStep({ phase: 'toss', server: 1, hitter: -1 }, false, true)?.kind).toBe('preparer');
    expect(guideStep({ phase: 'rally', server: 1, hitter: 1 }, false, false)?.text).toContain('Appuie sur J');
    expect(guideStep({ phase: 'dead', server: 0, hitter: 1 }, false, true)).toBeNull();
  });
  it('ne revient jamais une fois le premier geste fait', () => {
    expect(guideStep({ phase: 'serve', server: 0, hitter: -1 }, true, true)).toBeNull();
  });
  it('seule la frappe du joueur compte, pas le lancer ni les coups de l’adversaire', () => {
    const toss: MatchEvent = { t: 'toss', by: 0 };
    const theirs: MatchEvent = { t: 'hit', by: 1, kind: 'lift', speed: 30, q: 1 };
    expect(isFirstGesture(toss)).toBe(false);
    expect(isFirstGesture(theirs)).toBe(false);
    expect(isFirstGesture({ ...theirs, by: 0 })).toBe(true);
  });
  it('guide un joueur seul contre l’IA, jamais à deux ni en défi', () => {
    expect(needsGuide(false, [true, false], false)).toBe(true);
    expect(needsGuide(true, [true, false], false)).toBe(false);
    expect(needsGuide(false, [true, true], false)).toBe(false);
    expect(needsGuide(false, [true, false], true)).toBe(false);
  });
  it('le lancer automatique (7 s) laisse la main en place jusqu’à une vraie frappe', () => {
    const eng = aiMatch('kev', 'ines', { firstServer: 0 });
    for (let t = 0; t < 7.2; t += DT) eng.step([IDLE, IDLE]);
    expect(eng.phase).toBe('toss');
    expect(eng.drain().some((e) => isFirstGesture(e))).toBe(false);
  });
});

describe('accueil à un seul bouton', () => {
  it('nouveau joueur : « Servir » (le verbe du court) ; carrière en cours : « Reprendre » ; sinon « Carrière »', () => {
    expect(titleMenu(false, false).primary).toEqual({ act: 'first', label: 'Servir', testid: 'play' });
    expect(titleMenu(true, true).primary.act).toBe('resume');
    expect(titleMenu(false, true).primary.testid).toBe('career');
  });
  it('la Carrière reste toujours accessible, et une seule fois', () => {
    for (const [a, b] of [[false, false], [true, true], [false, true]] as const) {
      const m = titleMenu(a, b);
      const all = [m.primary, ...m.secondary].map((e) => e.testid);
      expect(all.filter((t) => t === 'career')).toHaveLength(1);
      expect(new Set(all).size).toBe(all.length);
      for (const t of ['quick', 'duo', 'drills', 'help', 'options']) expect(all).toContain(t);
    }
  });
  it('« Reprendre » rouvre la carrière jouée le plus récemment', () => {
    expect(latestSlot([null, null, null])).toBeNull();
    expect(latestSlot([{ slot: 0, updatedAt: 5 }, null, { slot: 2, updatedAt: 9 }])).toBe(2);
  });
});
