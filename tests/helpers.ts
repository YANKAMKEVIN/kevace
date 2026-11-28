import { MatchEngine, type MatchConfig } from '../src/match/engine';
import { aiIntent, newBrain } from '../src/match/ai';
import { playerById } from '../src/data/players';
import type { MatchFormat } from '../src/match/scoring';

export const SHORT: MatchFormat = { setsToWin: 1, games: 2, decisivePoint: true };

export function aiMatch(a: string, b: string, opts: Partial<MatchConfig> & { skills?: [number, number] } = {}): MatchEngine {
  const pa = playerById(a);
  const pb = playerById(b);
  const skills = opts.skills ?? [0.9, 0.9];
  return new MatchEngine({
    players: [
      { def: pa, stats: { ...pa.stats }, skill: skills[0], human: false },
      { def: pb, stats: { ...pb.stats }, skill: skills[1], human: false },
    ],
    venueId: opts.venueId ?? 'azur',
    format: opts.format ?? SHORT,
    seed: opts.seed ?? 1,
    specials: opts.specials ?? true,
  });
}

/** Joue un match complet IA contre IA ; renvoie le moteur terminé. */
export function playOut(eng: MatchEngine, maxSeconds = 3600): MatchEngine {
  const brains = [newBrain(0, eng.cfg.seed + 11), newBrain(1, eng.cfg.seed + 23)] as const;
  const steps = maxSeconds * 120;
  for (let i = 0; i < steps && !eng.over; i++) {
    eng.step([aiIntent(brains[0], eng), aiIntent(brains[1], eng)]);
    eng.drain();
  }
  return eng;
}
