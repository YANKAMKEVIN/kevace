/**
 * Déroulé de la carrière : inscription aux tournois, tableau, résultats,
 * points de classement, gains, fin de saison. Fonctions pures sur l'état.
 */
import { CALENDAR, TIER_COINS, TIER_CUTOFF, TIER_POINTS, eventById } from './calendar';
import { generateTour, rankOf, rankingOrder, strength } from './tour';
import { affinity, simMatch } from './quicksim';
import { addXp, effectiveStats, matchXp, zeroStats } from './progression';
import { checkAchievements } from './achievements';
import { YOU, type CareerState, type Difficulty, type DrawMatch, type EventDef, type Round, type TourPlayer, type TournamentRun } from './types';
import { playerById } from '../data/players';
import { venueById } from '../data/venues';
import { Rng } from '../core/rng';
import { clamp } from '../core/math';

export const DIFF_OFFSET: Record<Difficulty, number> = { facile: -0.16, normal: 0, difficile: 0.1, legende: 0.2 };
export const DIFF_LABEL: Record<Difficulty, string> = { facile: 'Facile', normal: 'Normal', difficile: 'Difficile', legende: 'Légende' };

export function newCareer(playerId: string, difficulty: Difficulty, seed: number): CareerState {
  playerById(playerId);
  return {
    playerId,
    alloc: zeroStats(),
    level: 1,
    xp: 0,
    statPoints: 0,
    coins: 100,
    points: 180,
    owned: [],
    equipped: {},
    season: 1,
    week: 0,
    difficulty,
    tour: generateTour(playerId, seed),
    run: null,
    results: [],
    achievements: [],
    totals: { matches: 0, wins: 0, aces: 0, winners: 0, specials: 0, perfects: 0, titles: 0, majors: 0, crowns: 0, bestRank: 99, longestRally: 0, fastestServe: 0, setsLost0: 0, comebacks: 0 },
    news: [`Bienvenue sur le Circuit Soleil ! Première étape : ${CALENDAR[0]!.name}.`],
    grandSlam: false,
    drills: {},
    seed,
  };
}

export const currentEvent = (c: CareerState): EventDef => CALENDAR[c.week]!;
export const myRank = (c: CareerState): number => rankOf(c.tour, c.points);
export const tourById = (c: CareerState, id: string): TourPlayer | undefined => c.tour.find((p) => p.id === id);

export function displayName(c: CareerState, id: string): string {
  if (id === YOU) return playerById(c.playerId).name;
  return tourById(c, id)?.name ?? id;
}

export type Entry = 'direct' | 'qualif' | 'refus';
export function entryStatus(c: CareerState): Entry {
  const ev = currentEvent(c);
  const r = myRank(c);
  if (r <= TIER_CUTOFF[ev.tier]) return 'direct';
  return ev.tier === 'couronne' ? 'refus' : 'qualif';
}

function rng(c: CareerState, salt: number): Rng {
  return new Rng((c.seed * 31 + c.season * 977 + c.week * 131 + salt) >>> 0);
}

/** Force d'un joueur du circuit sur une surface donnée. */
function power(c: CareerState, id: string, ev: EventDef): number {
  if (id === YOU) {
    const s = effectiveStats(c);
    return strength({ stats: s, rating: 0.82 + c.level * 0.006 }) + affinity(playerById(c.playerId).style, venueById(ev.venueId).surface);
  }
  const p = tourById(c, id)!;
  return strength(p) + affinity(p.style, venueById(ev.venueId).surface) + (c.season - 1) * 0.015;
}

/** Choisit les 7 adversaires du tableau selon le niveau du tournoi. */
function pickField(c: CareerState, ev: EventDef, r: Rng): string[] {
  const order = rankingOrder(c.tour, c.points).map((x) => x.id).filter((id) => id !== YOU);
  if (ev.tier === 'couronne') return order.slice(0, 7);
  const window = ev.tier === 'majeur' ? order.slice(0, 16) : ev.tier === 'open' ? order.slice(3, 22) : order.slice(10, 31);
  return r.shuffle([...window]).slice(0, 7);
}

export function startEvent(c: CareerState): TournamentRun | null {
  const ev = currentEvent(c);
  const entry = entryStatus(c);
  if (entry === 'refus') return null;
  const r = rng(c, 1);
  const field = pickField(c, ev, r);
  // Têtes de série : le mieux classé et le joueur affrontent les plus faibles au premier tour.
  const entrants = r.shuffle([YOU, ...field]);
  const quarters: DrawMatch[] = [];
  for (let i = 0; i < 4; i++) quarters.push({ a: entrants[i * 2]!, b: entrants[i * 2 + 1]!, winner: null, score: '' });
  let qualif: DrawMatch | null = null;
  if (entry === 'qualif') {
    const order = rankingOrder(c.tour, c.points).map((x) => x.id).filter((id) => id !== YOU && !field.includes(id));
    const pool = order.slice(Math.max(0, order.length - 14));
    qualif = { a: YOU, b: r.pick(pool), winner: null, score: '' };
  }
  c.run = { eventId: ev.id, rounds: [quarters], current: qualif ? -1 : 0, qualif, eliminated: false, champion: null };
  return c.run;
}

/** Match du joueur à jouer maintenant. */
export function myMatch(c: CareerState): { m: DrawMatch; round: Round } | null {
  const run = c.run;
  if (!run || run.eliminated || run.champion) return null;
  if (run.current === -1) return run.qualif ? { m: run.qualif, round: 'qualif' } : null;
  const m = run.rounds[run.current]?.find((x) => x.a === YOU || x.b === YOU);
  if (!m) return null;
  return { m, round: (['quart', 'demi', 'finale'] as Round[])[run.current]! };
}

export function opponentId(c: CareerState): string | null {
  const mm = myMatch(c);
  if (!mm) return null;
  return mm.m.a === YOU ? mm.m.b : mm.m.a;
}

/** Habileté IA d'un adversaire : note de base + saison + difficulté + enjeu du tour. */
export function opponentSkill(c: CareerState, id: string, round: Round): number {
  const p = tourById(c, id)!;
  const roundBonus = round === 'finale' ? 0.04 : round === 'demi' ? 0.02 : 0;
  return clamp(p.rating + (c.season - 1) * 0.03 + DIFF_OFFSET[c.difficulty] + roundBonus, 0.45, 1.2);
}

export function opponentStats(c: CareerState, id: string) {
  const p = tourById(c, id)!;
  const grow = Math.min(2, (c.season - 1) * 0.5);
  const s = { ...p.stats };
  for (const k of Object.keys(s) as (keyof typeof s)[]) s[k] = Math.min(10, s[k] + grow);
  return s;
}

function simRound(c: CareerState, ev: EventDef, round: DrawMatch[], r: Rng): void {
  for (const m of round) {
    if (m.winner) continue;
    const res = simMatch(r, power(c, m.a, ev), power(c, m.b, ev), 6);
    m.winner = res.aWins ? m.a : m.b;
    m.score = res.score;
  }
}

function nextRound(prev: DrawMatch[]): DrawMatch[] {
  const out: DrawMatch[] = [];
  for (let i = 0; i < prev.length; i += 2) out.push({ a: prev[i]!.winner!, b: prev[i + 1]!.winner!, winner: null, score: '' });
  return out;
}

export interface MatchReport {
  won: boolean;
  score: string;
  gamesWon: number;
  aces: number;
  winners: number;
  specials: number;
  perfects: number;
  longestRally: number;
  fastestServe: number;
  lostNoGames?: boolean;
}

export interface MatchOutcome {
  xp: number;
  levels: number;
  achievements: string[];
  eventOver: boolean;
  title: boolean;
}

/** Enregistre le résultat du match du joueur et fait avancer le tableau. */
export function recordMatch(c: CareerState, rep: MatchReport): MatchOutcome {
  const run = c.run;
  const mm = myMatch(c);
  if (!run || !mm) throw new Error('Aucun match en cours');
  const ev = eventById(run.eventId);
  const opp = mm.m.a === YOU ? mm.m.b : mm.m.a;
  mm.m.winner = rep.won ? YOU : opp;
  mm.m.score = rep.score;
  const t = c.totals;
  t.matches++;
  if (rep.won) t.wins++;
  t.aces += rep.aces;
  t.winners += rep.winners;
  t.specials += rep.specials;
  t.perfects += rep.perfects;
  t.longestRally = Math.max(t.longestRally, rep.longestRally);
  t.fastestServe = Math.max(t.fastestServe, Math.round(rep.fastestServe));
  const xp = matchXp(rep.won, rep.gamesWon, rep.perfects, rep.specials);
  const levels = addXp(c, xp);
  const r = rng(c, 7 + Math.max(0, run.current));
  let eventOver = false;
  let title = false;
  if (run.current === -1) {
    if (!rep.won) {
      run.eliminated = true;
      // Le qualifié prend la place du joueur et le tableau se joue sans lui.
      for (const m of run.rounds[0]!) {
        if (m.a === YOU) m.a = opp;
        if (m.b === YOU) m.b = opp;
      }
      let cur = run.rounds[0]!;
      simRound(c, ev, cur, r);
      while (cur.length > 1) {
        cur = nextRound(cur);
        simRound(c, ev, cur, r);
        run.rounds.push(cur);
      }
      run.champion = cur[0]!.winner;
      eventOver = true;
    } else run.current = 0;
  } else {
    const round = run.rounds[run.current]!;
    simRound(c, ev, round, r);
    if (!rep.won) {
      run.eliminated = true;
      // On termine le tableau pour connaître le vainqueur.
      let cur = round;
      while (cur.length > 1) {
        cur = nextRound(cur);
        simRound(c, ev, cur, r);
        run.rounds.push(cur);
      }
      run.champion = cur[0]!.winner;
      eventOver = true;
    } else if (round.length === 1) {
      run.champion = YOU;
      title = true;
      eventOver = true;
    } else {
      run.rounds.push(nextRound(round));
      run.current++;
    }
  }
  if (eventOver) finishEvent(c);
  const ach = checkAchievements(c);
  return { xp, levels, achievements: ach, eventOver, title };
}

/** Tour atteint par un joueur dans le tableau. */
function reached(run: TournamentRun, id: string): Round | 'titre' {
  if (run.champion === id) return 'titre';
  let last: Round = 'quart';
  run.rounds.forEach((round, i) => {
    if (round.some((m) => m.a === id || m.b === id)) last = (['quart', 'demi', 'finale'] as Round[])[i]!;
  });
  return last;
}

const REACH_INDEX: Record<Round | 'titre', number> = { qualif: -1, quart: 0, demi: 1, finale: 2, titre: 3 };

function finishEvent(c: CareerState): void {
  const run = c.run!;
  const ev = eventById(run.eventId);
  const pts = TIER_POINTS[ev.tier];
  const coins = TIER_COINS[ev.tier];
  const r = rng(c, 99);
  // Points des joueurs du tableau.
  const inDraw = new Set<string>();
  for (const m of run.rounds[0]!) {
    inDraw.add(m.a);
    inDraw.add(m.b);
  }
  const champion = run.champion ?? '';
  for (const id of inDraw) {
    if (id === YOU) continue;
    const idx = REACH_INDEX[reached(run, id)];
    const p = tourById(c, id)!;
    p.points += pts[Math.max(0, idx)]!;
  }
  let myReach: Round | 'titre' = 'qualif';
  let myPts = 0;
  let myCoins = 0;
  if (run.current === -1 || !inDraw.has(YOU)) {
    myPts = Math.round(pts[0] * 0.25);
    myCoins = Math.round(coins[0] * 0.4);
  } else {
    myReach = reached(run, YOU);
    const idx = REACH_INDEX[myReach];
    myPts = pts[idx]!;
    myCoins = coins[idx]!;
  }
  c.points += myPts;
  c.coins += myCoins;
  if (myReach === 'titre') {
    c.totals.titles++;
    if (ev.tier === 'majeur') c.totals.majors++;
    if (ev.tier === 'couronne') c.totals.crowns++;
  }
  c.results.push({ season: c.season, eventId: ev.id, reached: myReach, points: myPts, coins: myCoins });
  simulateOthers(c, ev, inDraw, r);
  c.totals.bestRank = Math.min(c.totals.bestRank, myRank(c));
  const champName = displayName(c, champion);
  c.news.unshift(
    myReach === 'titre'
      ? `🏆 Vous remportez le ${ev.name} ! (+${myPts} pts)`
      : `${ev.name} : victoire de ${champName}. Vous : ${myReach === 'qualif' ? 'éliminé en qualifications' : labelReach(myReach)} (+${myPts} pts).`,
  );
  c.news = c.news.slice(0, 30);
}

function labelReach(r: Round | 'titre'): string {
  return r === 'titre' ? 'titre' : r === 'quart' ? 'quart de finale' : r === 'demi' ? 'demi-finale' : r === 'finale' ? 'finaliste' : 'qualifications';
}

/** Les joueurs absents du tableau disputent d'autres tournois cette semaine-là. */
function simulateOthers(c: CareerState, ev: EventDef, inDraw: Set<string>, r: Rng): void {
  if (ev.tier === 'couronne') return;
  const lower = ev.tier === 'majeur' ? 'open' : 'challenger';
  const pts = TIER_POINTS[lower];
  const rest = r.shuffle(c.tour.filter((p) => !inDraw.has(p.id)));
  for (let g = 0; g + 8 <= rest.length; g += 8) {
    let round = rest.slice(g, g + 8).map((p) => p.id);
    let depth = 0;
    const best = new Map<string, number>();
    while (round.length > 1) {
      const next: string[] = [];
      for (let i = 0; i < round.length; i += 2) {
        const a = round[i]!;
        const b = round[i + 1]!;
        const res = simMatch(r, power(c, a, ev), power(c, b, ev), 6);
        const w = res.aWins ? a : b;
        best.set(a, depth);
        best.set(b, depth);
        next.push(w);
      }
      round = next;
      depth++;
    }
    best.set(round[0]!, 3);
    for (const [id, d] of best) tourById(c, id)!.points += pts[d]!;
  }
}

/** Passe le tournoi actuel (non qualifié pour la Couronne, ou abandon volontaire). */
export function skipEvent(c: CareerState): void {
  const ev = currentEvent(c);
  const r = rng(c, 5);
  if (ev.tier === 'couronne') {
    // Les 8 meilleurs se disputent la Couronne sans vous.
    const order = rankingOrder(c.tour, c.points).map((x) => x.id).filter((id) => id !== YOU).slice(0, 8);
    let round = r.shuffle(order);
    const pts = TIER_POINTS.couronne;
    let depth = 0;
    while (round.length > 1) {
      const next: string[] = [];
      for (let i = 0; i < round.length; i += 2) {
        const res = simMatch(r, power(c, round[i]!, ev), power(c, round[i + 1]!, ev), 6);
        const w = res.aWins ? round[i]! : round[i + 1]!;
        const l = res.aWins ? round[i + 1]! : round[i]!;
        tourById(c, l)!.points += pts[depth]!;
        next.push(w);
      }
      round = next;
      depth++;
    }
    tourById(c, round[0]!)!.points += pts[3];
    c.news.unshift(`${ev.name} : ${displayName(c, round[0]!)} est sacré sans vous. Visez le top 8 la saison prochaine !`);
  } else {
    simulateOthers(c, ev, new Set([YOU]), r);
    c.news.unshift(`Vous faites l’impasse sur le ${ev.name}.`);
  }
  c.results.push({ season: c.season, eventId: ev.id, reached: 'absent', points: 0, coins: 0 });
  c.run = null;
  advanceWeek(c);
}

/** Après l'écran de bilan du tournoi : semaine suivante (et fin de saison éventuelle). */
export function closeEvent(c: CareerState): { seasonOver: boolean } {
  c.run = null;
  return advanceWeek(c);
}

function advanceWeek(c: CareerState): { seasonOver: boolean } {
  c.week++;
  if (c.week < CALENDAR.length) {
    c.news.unshift(`Prochaine étape : ${CALENDAR[c.week]!.name}.`);
    return { seasonOver: false };
  }
  endSeason(c);
  return { seasonOver: true };
}

export function seasonTitles(c: CareerState, season: number): string[] {
  return c.results.filter((r) => r.season === season && r.reached === 'titre').map((r) => r.eventId);
}

function endSeason(c: CareerState): void {
  const titles = seasonTitles(c, c.season);
  const majors = CALENDAR.filter((e) => e.tier === 'majeur' || e.tier === 'couronne').every((e) => titles.includes(e.id));
  if (majors) c.grandSlam = true;
  checkAchievements(c);
  const r = rng(c, 404);
  for (const p of c.tour) {
    p.points = Math.round(p.points * 0.45);
    p.rating = clamp(p.rating + r.range(-0.03, 0.035), 0.55, 1.08);
  }
  c.points = Math.round(c.points * 0.45);
  c.news.unshift(`Saison ${c.season} terminée : vous finissez n°${myRank(c)} mondial. La saison ${c.season + 1} commence !`);
  c.season++;
  c.week = 0;
}
