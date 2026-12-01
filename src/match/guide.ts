/**
 * Premier geste guidé (module pur, sans DOM) : selon l'état du match, ce que la main fantôme
 * désigne au nouveau joueur. Elle montre toujours le bouton Frappe (touche J au clavier) :
 * au service, il lance puis frappe la balle ; au retour, il prépare le coup.
 * Le guidage s'arrête à la première frappe du joueur et ne revient plus (profil sauvegardé).
 */
import type { Phase } from './engine';
import type { Side } from './scoring';
import type { MatchEvent } from './types';

export type GuideKind = 'lancer' | 'servir' | 'preparer';

export interface GuideStep {
  kind: GuideKind;
  /** Ce que la main désigne : le bouton Frappe (ou la touche J). */
  target: 'lift';
  text: string;
}

/** L'état du match dont le guide a besoin. */
export interface GuideView {
  phase: Phase;
  server: Side;
  /** Dernier frappeur (-1 : personne). */
  hitter: Side | -1;
}

const TEXT: Record<GuideKind, { touch: string; keys: string }> = {
  lancer: { touch: 'Touchez Frappe : vous lancez la balle', keys: 'Appuyez sur J : vous lancez la balle' },
  servir: { touch: 'Encore Frappe, en haut du lancer : servez !', keys: 'Encore J, en haut du lancer : servez !' },
  preparer: { touch: 'Touchez Frappe avant que la balle arrive : vous frappez tout seul', keys: 'Appuyez sur J avant que la balle arrive : vous frappez tout seul' },
};

/** Ce que la main désigne maintenant, ou null (guidage fini, ou rien à faire ce moment-ci). */
export function guideStep(v: GuideView, done: boolean, touch: boolean, me: Side = 0): GuideStep | null {
  if (done) return null;
  let kind: GuideKind | null = null;
  if (v.phase === 'serve') kind = v.server === me ? 'lancer' : 'preparer';
  else if (v.phase === 'toss') kind = v.server === me ? 'servir' : 'preparer';
  else if (v.phase === 'rally') kind = v.hitter === me ? null : 'preparer';
  if (!kind) return null;
  return { kind, target: 'lift', text: touch ? TEXT[kind].touch : TEXT[kind].keys };
}

/** Le premier geste est fait quand le joueur frappe la balle (service ou retour). */
export function isFirstGesture(e: MatchEvent, me: Side = 0): boolean {
  return e.t === 'hit' && e.by === me;
}

/** Faut-il guider ce match ? Seulement un joueur seul contre l'IA, hors défis, tant qu'il n'a jamais frappé. */
export function needsGuide(seenTutorial: boolean, humans: readonly [boolean, boolean], drill: boolean): boolean {
  return !seenTutorial && !drill && humans[0] && !humans[1];
}
