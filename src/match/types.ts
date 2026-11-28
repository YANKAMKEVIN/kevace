import type { Side } from './scoring';

export type ShotType = 'lift' | 'slice' | 'lob';
export type ShotKind = ShotType | 'amorti' | 'smash' | 'service' | 'plongeon' | 'special';

/** Modificateurs de trajectoire (coups signature). */
export interface BallMods {
  /** Accélération latérale (m/s²) : balle courbe. */
  curve: number;
  /** Gravité supplémentaire après le sommet (balle qui plonge). */
  dip: number;
  /** Multiplicateur de restitution verticale au rebond. */
  bounceMul: number;
  /** Multiplicateur de vitesse horizontale au rebond. */
  skidMul: number;
  /** Accélération latérale après le rebond (balle qui fuit). */
  runAway: number;
}

export const NO_MODS: BallMods = { curve: 0, dip: 0, bounceMul: 1, skidMul: 1, runAway: 0 };

export interface BallState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Effet : > 0 lift, < 0 slice, dans [-1, 1]. */
  spin: number;
  mods: BallMods;
  /** Dernier frappeur (-1 : personne). */
  hitter: Side | -1;
  /** Nombre de rebonds depuis la dernière frappe. */
  bounces: number;
  /** Position du premier rebond depuis la frappe. */
  firstBounce: { x: number; y: number } | null;
  /** La balle est un service (la zone de validité est le carré de service). */
  serve: boolean;
  /** Visible / en jeu. */
  live: boolean;
  /** Le coup est un coup signature (rendu spécial). */
  special: boolean;
  /** Vitesse au départ (m/s, pour l'affichage). */
  speed0: number;
  /** Balle lourde : pénalité de qualité pour le relanceur (0..1). */
  heavy: number;
  /** Recul infligé au relanceur (m). */
  push: number;
}

export function newBall(): BallState {
  return {
    x: 0, y: 0, z: 1, vx: 0, vy: 0, vz: 0, spin: 0, mods: { ...NO_MODS },
    hitter: -1, bounces: 0, firstBounce: null, serve: false, live: false, special: false, speed0: 0, heavy: 0, push: 0,
  };
}

export interface Intent {
  /** Déplacement souhaité dans le repère écran du joueur (x : droite, y : vers le filet). */
  mx: number;
  my: number;
  /** Bouton de frappe enfoncé ce pas-ci (front montant). */
  press: ShotType | null;
  /** Bouton de frappe maintenu. */
  hold: boolean;
  /** Armer le coup signature (front montant). */
  special: boolean;
  /** Visée au moment de la frappe, repère du joueur : x ∈ [-1, 1] (droite), y ∈ [-1, 1] (+1 = profond). */
  aimX: number;
  aimY: number;
}

export const IDLE: Intent = { mx: 0, my: 0, press: null, hold: false, special: false, aimX: 0, aimY: 0 };

export type MatchEvent =
  | { t: 'hit'; by: Side; kind: ShotKind; speed: number; q: number }
  | { t: 'bounce'; x: number; y: number; good: boolean }
  | { t: 'net' }
  | { t: 'toss'; by: Side }
  | { t: 'fault'; double: boolean }
  | { t: 'let' }
  | { t: 'point'; winner: Side; reason: PointReason }
  | { t: 'game'; winner: Side }
  | { t: 'set'; winner: Side }
  | { t: 'match'; winner: Side }
  | { t: 'special-ready'; by: Side }
  | { t: 'perfect'; by: Side };

export type PointReason = 'ace' | 'double-faute' | 'gagnant' | 'faute' | 'filet' | 'out' | 'service-gagnant';

export const REASON_LABEL: Record<PointReason, string> = {
  ace: 'Ace !',
  'double-faute': 'Double faute',
  gagnant: 'Coup gagnant !',
  faute: 'Faute directe',
  filet: 'Filet',
  out: 'Faute !',
  'service-gagnant': 'Service gagnant',
};
