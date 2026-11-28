import type { MatchEngine } from '../src/match/engine';

export function scoreStringOf(eng: MatchEngine): string {
  return eng.score.history.map((h) => `${h[0]}-${h[1]}`).join(' ');
}
