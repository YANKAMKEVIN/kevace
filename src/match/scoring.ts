/**
 * Comptage officiel du tennis, pur et testable : points, jeux, sets, jeu décisif,
 * alternance du service et côté de service.
 */
export type Side = 0 | 1;

export interface MatchFormat {
  /** Nombre de sets gagnants : 1 (un set) ou 2 (deux sets gagnants). */
  setsToWin: 1 | 2;
  /** Jeux pour gagner un set (2, 3, 4 ou 6). */
  games: 2 | 3 | 4 | 6;
  /** Point décisif à 40-40 (pas d'avantage). */
  decisivePoint: boolean;
}

export interface ScoreState {
  format: MatchFormat;
  points: [number, number];
  games: [number, number];
  sets: [number, number];
  history: [number, number][];
  tiebreak: boolean;
  /** Serveur du point en cours. */
  server: Side;
  /** Serveur du premier point du jeu décisif (pour reprendre l'alternance ensuite). */
  tbFirstServer: Side;
  winner: Side | -1;
  /** Nombre total de points joués (statistiques). */
  played: number;
}

export type ScoreEvent = 'point' | 'game' | 'set' | 'match';

export function newScore(format: MatchFormat, firstServer: Side = 0): ScoreState {
  return {
    format,
    points: [0, 0],
    games: [0, 0],
    sets: [0, 0],
    history: [],
    tiebreak: false,
    server: firstServer,
    tbFirstServer: firstServer,
    winner: -1,
    played: 0,
  };
}

export const other = (s: Side): Side => (s === 0 ? 1 : 0);

export function tiebreakTarget(f: MatchFormat): number {
  return f.games <= 3 ? 5 : 7;
}

/** Applique un point gagné et renvoie l'évènement le plus important produit. */
export function awardPoint(s: ScoreState, who: Side): ScoreEvent {
  if (s.winner !== -1) return 'match';
  s.played++;
  const opp = other(who);
  s.points[who]++;
  const pw = s.points[who];
  const po = s.points[opp];
  let gameWon = false;
  if (s.tiebreak) {
    const tgt = tiebreakTarget(s.format);
    if (pw >= tgt && pw - po >= 2) gameWon = true;
    else {
      // Alternance : un service, puis deux par deux.
      const n = pw + po;
      if (n % 2 === 1) s.server = other(s.server);
    }
  } else if (s.format.decisivePoint) {
    if (pw >= 4) gameWon = true;
  } else if (pw >= 4 && pw - po >= 2) {
    gameWon = true;
  } else if (pw >= 4 && po >= 4 && pw === po) {
    // Retour à égalité : on garde 3-3 pour simplifier l'affichage.
    s.points[who] = 3;
    s.points[opp] = 3;
  }
  if (!gameWon) return 'point';
  return winGame(s, who);
}

function winGame(s: ScoreState, who: Side): ScoreEvent {
  const opp = other(who);
  s.points = [0, 0];
  const wasTb = s.tiebreak;
  s.games[who]++;
  const gw = s.games[who];
  const go = s.games[opp];
  const n = s.format.games;
  const setWon = wasTb || (gw >= n && gw - go >= 2);
  if (wasTb) {
    s.tiebreak = false;
    s.server = other(s.tbFirstServer);
  } else {
    s.server = other(s.server);
  }
  if (!setWon) {
    if (gw === n && go === n) {
      s.tiebreak = true;
      s.tbFirstServer = s.server;
    }
    return 'game';
  }
  s.history.push([s.games[0], s.games[1]]);
  s.games = [0, 0];
  s.sets[who]++;
  if (s.sets[who] >= s.format.setsToWin) {
    s.winner = who;
    return 'match';
  }
  return 'set';
}

/** Côté de service : 'droite' (égalité) quand le total de points du jeu est pair. */
export function serveSide(s: ScoreState): 'droite' | 'gauche' {
  return (s.points[0] + s.points[1]) % 2 === 0 ? 'droite' : 'gauche';
}

const CALLS = ['0', '15', '30', '40'];

/** Libellé des points d'un joueur (« 15 », « AV »…). */
export function pointLabel(s: ScoreState, who: Side): string {
  if (s.tiebreak) return String(s.points[who]);
  const pw = s.points[who];
  const po = s.points[other(who)];
  if (pw >= 3 && po >= 3 && !s.format.decisivePoint) {
    if (pw === po) return '40';
    return pw > po ? 'AV' : '40';
  }
  return CALLS[Math.min(pw, 3)]!;
}

/** Annonce de l'arbitre, du point de vue du serveur. */
export function scoreCall(s: ScoreState): string {
  if (s.tiebreak) return `${s.points[s.server]} – ${s.points[other(s.server)]}`;
  const a = s.points[s.server];
  const b = s.points[other(s.server)];
  if (a === 0 && b === 0) return '';
  if (a >= 3 && b >= 3) {
    if (s.format.decisivePoint) return 'Point décisif';
    if (a === b) return 'Égalité';
    return a > b ? 'Avantage service' : 'Avantage retour';
  }
  if (a === b) return `${CALLS[a]} partout`;
  return `${CALLS[a]} – ${CALLS[b]}`;
}

/** Balle de break / de jeu / de set / de match pour le joueur `who` ? */
export function isPointFor(s: ScoreState, who: Side): boolean {
  const pw = s.points[who];
  const po = s.points[other(who)];
  if (s.tiebreak) return pw + 1 >= tiebreakTarget(s.format) && pw + 1 - po >= 2;
  if (s.format.decisivePoint) return pw >= 3;
  return pw >= 3 && pw > po;
}

export function wouldWinSet(s: ScoreState, who: Side): boolean {
  if (!isPointFor(s, who)) return false;
  if (s.tiebreak) return true;
  const gw = s.games[who] + 1;
  const go = s.games[other(who)];
  return gw >= s.format.games && gw - go >= 2;
}

export function pressureLabel(s: ScoreState): string | null {
  for (const who of [0, 1] as Side[]) {
    if (!wouldWinSet(s, who)) continue;
    return s.sets[who] + 1 >= s.format.setsToWin ? `Balle de match` : `Balle de set`;
  }
  const ret = other(s.server);
  if (!s.tiebreak && isPointFor(s, ret)) return 'Balle de break';
  return null;
}
