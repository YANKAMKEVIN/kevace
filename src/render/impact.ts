/**
 * La frappe se sent : chaque coup laisse une onde et des éclats au point de contact, d'autant plus
 * forts que la balle part vite ; un « Parfait », un smash ou un coup signature figent l'image un
 * instant (arrêt sur frappe, comme dans les jeux de sport) ; l'échange se compte à l'écran dès qu'il
 * dure. Fonctions pures, testées.
 */
import { clamp } from '../core/math';

export type Frappe = 'normal' | 'parfait' | 'smash' | 'signature';

/** Durée de vie d'une onde d'impact (s). */
export const ONDE_S = 0.4;
/** Arrêt sur frappe (s de temps réel) selon le coup ; 0 = pas d'arrêt. */
export const ARRET_S: Record<Frappe, number> = { normal: 0, parfait: 0.07, smash: 0.06, signature: 0.11 };

/** Force d'un coup (0,25 … 1) : vitesse de départ en km/h, relevée pour les coups marquants. */
export function forceFrappe(kmh: number, coup: Frappe): number {
  const base = clamp((kmh - 40) / 140, 0, 1);
  const bonus = coup === 'signature' ? 0.45 : coup === 'smash' || coup === 'parfait' ? 0.25 : 0;
  return clamp(0.25 + base * 0.6 + bonus, 0.25, 1);
}

/** Onde à l'instant t (s) : rayon relatif (0 → 1, décélère) et opacité (1 → 0). */
export function onde(t: number): { r: number; a: number } {
  const k = clamp(t / ONDE_S, 0, 1);
  return { r: 1 - (1 - k) * (1 - k) * (1 - k), a: 1 - k };
}

/** Nombre d'éclats lancés au contact. */
export function eclats(force: number): number {
  return Math.round(4 + clamp(force, 0, 1) * 10);
}

export interface Palier {
  /** Texte de la plaque. */
  texte: string;
  /** 1 : l'échange dure, 2 : bel échange (doré), 3 : échange fou. */
  niveau: 1 | 2 | 3;
}

/** À partir de combien de frappes l'échange s'affiche. */
export const ECHANGE_VISIBLE = 4;

/** Plaque de l'échange en cours après `n` frappes (null tant qu'il est court). */
export function palierEchange(n: number): Palier | null {
  if (n < ECHANGE_VISIBLE) return null;
  if (n >= 16) return { texte: `Échange fou · ${n}`, niveau: 3 };
  if (n >= 10) return { texte: `Bel échange · ${n}`, niveau: 2 };
  return { texte: `Échange · ${n}`, niveau: 1 };
}

/** Nature du coup d'après l'événement de frappe et le « Parfait » qui l'a précédé. */
export function natureFrappe(kind: string, parfait: boolean): Frappe {
  if (kind === 'special') return 'signature';
  if (kind === 'smash') return 'smash';
  return parfait ? 'parfait' : 'normal';
}
