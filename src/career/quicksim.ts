/** Simulation rapide des matchs entre joueurs IA (tableaux, autres tournois). */
import { Rng } from '../core/rng';
import type { Style } from '../data/players';
import type { Surface } from '../data/venues';

/** Affinités style / surface. */
const AFFINITY: Partial<Record<Style, Partial<Record<Surface, number>>>> = {
  puissance: { dur: 0.03, moquette: 0.03, terre: -0.02 },
  defense: { terre: 0.04, sable: 0.03, gazon: -0.03 },
  'service-volee': { gazon: 0.05, moquette: 0.04, terre: -0.04 },
  lifteur: { terre: 0.05, sable: 0.03, gazon: -0.03 },
  toucher: { gazon: 0.03, terre: 0.01 },
  canonnier: { gazon: 0.05, moquette: 0.05, terre: -0.05, sable: -0.03 },
  magicien: { sable: 0.03, terre: 0.02 },
};

export function affinity(style: Style, surface: Surface): number {
  return AFFINITY[style]?.[surface] ?? 0;
}

export function winProbability(sa: number, sb: number): number {
  return 1 / (1 + Math.exp(-(sa - sb) * 9));
}

/** Score crédible pour un set gagné (format court du circuit). */
export function fakeScore(rng: Rng, games: number): string {
  const loser = rng.int(0, games - 1);
  if (loser === games - 1 && rng.chance(0.4)) return `${games + 1}-${games - 1}`;
  return `${games}-${loser}`;
}

export function simMatch(rng: Rng, sa: number, sb: number, games: number): { aWins: boolean; score: string } {
  const aWins = rng.next() < winProbability(sa, sb);
  return { aWins, score: fakeScore(rng, games) };
}
