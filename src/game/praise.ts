/**
 * Bilan d'après match (module pur, sans DOM) : un titre de victoire qui change d'un match à
 * l'autre, une phrase qui nomme la performance (ou ce qui a coûté le match, avec la règle pour
 * y remédier), et la prochaine récompense, montrée en dernier.
 */
import type { PlayerStats } from '../match/player';

export const WIN_TITLES = [
  'Victoire !',
  'Jeu, set et match !',
  'Quel match !',
  'Court conquis',
  'Coup de soleil !',
  'Imprenable',
  'Récital !',
  'Balle de match gagnée',
] as const;
export const LOSS_TITLE = 'Défaite';
export const ABANDON_TITLE = 'Abandon';

export interface MatchSummary {
  won: boolean;
  abandoned: boolean;
  /** Score du point de vue du joueur, ex. « 3-1 » ou « 6-4 3-6 7-5 ». */
  score: string;
  me: PlayerStats;
  them: PlayerStats;
  longestRally: number;
  /** Nom court de l'adversaire. */
  opponent: string;
}

/** Empreinte stable du match : le titre varie d'un match à l'autre sans hasard caché. */
function print(m: MatchSummary): number {
  let h = 2166136261;
  const s = `${m.score}|${m.me.points}|${m.them.points}|${m.longestRally}|${m.me.winners}|${m.me.aces}`;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function resultTitle(m: MatchSummary): string {
  if (m.abandoned) return ABANDON_TITLE;
  if (!m.won) return LOSS_TITLE;
  return WIN_TITLES[print(m) % WIN_TITLES.length]!;
}

const pl = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`;

/** Le joueur n'a perdu aucun jeu (« 3-0 », « 6-0 6-0 »). */
const shutout = (score: string): boolean => score.split(' ').every((s) => /^\d+-0$/.test(s));

/** Une phrase qui nomme ce que le joueur a fait, ou pourquoi il a perdu et comment y remédier. */
export function performanceLine(m: MatchSummary): string {
  const { me, them } = m;
  if (m.abandoned) return 'Match abandonné : il compte comme une défaite.';
  if (m.won) {
    if (shutout(m.score)) return `Pas un seul jeu laissé à ${m.opponent}.`;
    if (me.aces >= 3) return `${pl(me.aces, 'ace', 'aces')} : votre service a fait la loi.`;
    if (me.winners >= 4) return `${pl(me.winners, 'coup gagnant', 'coups gagnants')} : vous avez dicté l’échange.`;
    if (me.perfects >= 5) return `${pl(me.perfects, 'frappe parfaite', 'frappes parfaites')} : un toucher de balle en or.`;
    if (m.longestRally >= 12) return `Des échanges jusqu’à ${m.longestRally} frappes, et le dernier mot pour vous.`;
    return `${pl(me.points, 'point gagné', 'points gagnés')} contre ${them.points} face à ${m.opponent}.`;
  }
  const theirShots = them.winners + them.aces;
  // La cause la plus lourde (une double faute coûte un point sans jouer : elle compte double).
  const causes: [number, string][] = [
    [me.doubleFaults >= 2 ? me.doubleFaults * 2 : 0, `${pl(me.doubleFaults, 'double faute', 'doubles fautes')} : en deuxième balle, servez lifté (Lob), c’est le service le plus sûr.`],
    [me.errors, `${pl(me.errors, 'faute directe', 'fautes directes')} : préparez la frappe plus tôt, la balle part plus droit.`],
    [theirShots, `${pl(theirShots, 'coup gagnant', 'coups gagnants')} pour ${m.opponent} : restez au centre et préparez tôt pour les rattraper.`],
  ];
  const worst = causes.reduce((a, b) => (b[0] > a[0] ? b : a));
  return worst[0] > 0 ? worst[1] : `${m.opponent} a fait la différence sur les points importants.`;
}

/** Ce qui attend le joueur après ce match : montré en dernier. */
export type NextContext =
  | { kind: 'career'; won: boolean; title: boolean; nextRound: string | null; xpToNext: number; nextLevel: number | null }
  | { kind: 'quick'; won: boolean; firstMatch: boolean; nextLevel: string | null; duo: boolean }
  | { kind: 'drill'; score: number; medal: number; thresholds: readonly [number, number, number] };

const MEDALS = ['de bronze', 'd’argent', 'd’or'] as const;

export function nextReward(n: NextContext): string {
  if (n.kind === 'drill') {
    if (n.medal >= 3) return `Médaille d’or : votre record à battre est de ${n.score}.`;
    const need = n.thresholds[n.medal]! - n.score;
    return `Encore ${need} pour la médaille ${MEDALS[n.medal]}.`;
  }
  if (n.kind === 'quick') {
    if (n.duo) return 'Revanche en un toucher : les côtés restent les mêmes.';
    if (n.firstMatch) return 'Prochaine étape : la Carrière, 32 joueurs et 9 tournois par saison.';
    if (!n.won) return 'Revanche en un toucher : même court, même adversaire.';
    return n.nextLevel ? `Prochain défi : un adversaire de niveau « ${n.nextLevel} ».` : 'Niveau Légende battu : la Couronne Solaire vous attend en Carrière.';
  }
  const lvl = n.nextLevel === null ? 'Niveau maximum atteint.' : `Encore ${n.xpToNext} XP pour le niveau ${n.nextLevel}.`;
  if (n.title) return `Titre en poche ! ${lvl}`;
  if (n.won && n.nextRound) return `Prochain tour : ${n.nextRound}. ${lvl}`;
  return lvl;
}
