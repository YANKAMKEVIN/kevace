/**
 * Moteur de match : machine à états (service, lancer, échange, point mort, fin),
 * frappes, règles (filet, faute, double rebond, carré de service) et comptage.
 * Déterministe à graine égale : utilisé tel quel par le jeu, l'IA et les tests.
 */
import { DT, HALF_L, HALF_W, KMH, SERVICE_Y } from './constants';
import { inRallyArea, inServiceBox, stepBall } from './ball';
import { newBall, type BallState, type Intent, type MatchEvent, type PointReason, type ShotType } from './types';
import { awardPoint, newScore, other, serveSide, type MatchFormat, type ScoreState, type Side } from './scoring';
import { forehandSide, movePlayer, newPlayer, reachOf, type PlayerRt } from './player';
import { planServe, planShot, solveShot, type ShotPlan } from './shots';
import { SURFACES, venueById, type SurfaceDef, type VenueDef } from '../data/venues';
import type { PlayerDef, Stats } from '../data/players';
import { Rng } from '../core/rng';
import { clamp } from '../core/math';

export interface PlayerSetup {
  def: PlayerDef;
  stats: Stats;
  /** Habileté : 1 = référence humaine ; IA de 0,55 (tranquille) à 1,1 (légende). */
  skill: number;
  human: boolean;
}

export interface MatchConfig {
  players: [PlayerSetup, PlayerSetup];
  venueId: string;
  format: MatchFormat;
  seed: number;
  /** Coups signature activés. */
  specials?: boolean;
  /** Frappe automatique quand la balle arrive sans bouton enfoncé (assistance). */
  autoSwing?: [boolean, boolean];
  firstServer?: Side;
  /** Mode entraînement : pas de comptage, le même joueur sert toujours. */
  drill?: boolean;
}

export type Phase = 'serve' | 'toss' | 'rally' | 'dead' | 'over';

/** Hauteur de lancer de balle au service. */
const TOSS_VZ = 6.3;
const TOSS_Z0 = 1.25;
const IDEAL_TOSS_Z = 2.95;

export class MatchEngine {
  readonly cfg: MatchConfig;
  readonly venue: VenueDef;
  readonly surf: SurfaceDef;
  readonly rng: Rng;
  score: ScoreState;
  ball: BallState = newBall();
  players: [PlayerRt, PlayerRt];
  phase: Phase = 'serve';
  phaseT = 0;
  /** Fautes de service dans le point en cours (0 ou 1). */
  faults = 0;
  rally = 0;
  longestRally = 0;
  time = 0;
  events: MatchEvent[] = [];
  lastPoint: { winner: Side; reason: PointReason } | null = null;
  /** Temps depuis la dernière frappe (garde-fou). */
  sinceHit = 0;
  /** Côté qui doit jouer la prochaine frappe pendant l'échange. */
  private serveTimer = 0;

  constructor(cfg: MatchConfig) {
    this.cfg = cfg;
    this.venue = venueById(cfg.venueId);
    this.surf = SURFACES[this.venue.surface];
    this.rng = new Rng(cfg.seed);
    const [a, b] = cfg.players;
    this.players = [newPlayer(0, a.def, a.stats, a.skill, a.human), newPlayer(1, b.def, b.stats, b.skill, b.human)];
    this.score = newScore(cfg.format, cfg.firstServer ?? 0);
    this.startServe();
  }

  get server(): PlayerRt {
    return this.players[this.score.server];
  }
  get receiver(): PlayerRt {
    return this.players[other(this.score.server)];
  }
  get deuce(): boolean {
    return serveSide(this.score) === 'droite';
  }
  get over(): boolean {
    return this.phase === 'over';
  }
  /** Joueur qui doit frapper la balle en jeu. */
  get striker(): Side | -1 {
    if (this.phase !== 'rally' || this.ball.hitter === -1) return -1;
    return other(this.ball.hitter);
  }

  private emit(e: MatchEvent): void {
    this.events.push(e);
  }

  drain(): MatchEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  /** Position de service : derrière la ligne de fond, du bon côté. */
  serveSpot(): { x: number; y: number } {
    const s = this.score.server;
    const right = this.deuce ? 1 : -1;
    return { x: (s === 0 ? 1 : -1) * right * 0.85, y: s === 0 ? -HALF_L - 0.25 : HALF_L + 0.25 };
  }

  /** Bande latérale autorisée au serveur. */
  serveBand(): [number, number] {
    const spot = this.serveSpot();
    return spot.x > 0 ? [0.25, HALF_W - 0.3] : [-HALF_W + 0.3, -0.25];
  }

  private startServe(): void {
    this.phase = 'serve';
    this.phaseT = 0;
    this.serveTimer = 0;
    this.rally = 0;
    const sv = this.server;
    const rc = this.receiver;
    const spot = this.serveSpot();
    sv.x = spot.x;
    sv.y = spot.y;
    rc.x = -Math.sign(spot.x) * 2.3;
    rc.y = rc.side === 0 ? -HALF_L - 0.9 : HALF_L + 0.9;
    for (const p of this.players) {
      p.vx = p.vy = 0;
      p.charge = null;
      p.diveT = 0;
      p.swingT = 0;
    }
    const b = this.ball;
    Object.assign(b, newBall());
    b.x = sv.x + 0.3 * (sv.side === 0 ? 1 : -1);
    b.y = sv.y;
    b.z = 1.0;
    b.live = true;
  }

  step(intents: [Intent, Intent]): void {
    if (this.phase === 'over') return;
    const dt = DT;
    this.time += dt;
    this.phaseT += dt;
    switch (this.phase) {
      case 'serve':
        this.stepServe(intents, dt);
        break;
      case 'toss':
        this.stepToss(intents, dt);
        break;
      case 'rally':
        this.stepRally(intents, dt);
        break;
      case 'dead':
        this.stepDead(intents, dt);
        break;
    }
  }

  private armSpecial(p: PlayerRt, it: Intent): void {
    if (it.special && this.cfg.specials !== false && p.meter >= 100 && !p.armed) p.armed = true;
  }

  private stepServe(intents: [Intent, Intent], dt: number): void {
    const sv = this.server;
    const rc = this.receiver;
    movePlayer(sv, { ...intents[sv.side], my: 0 }, dt, this.serveSpot().y, this.serveBand());
    movePlayer(rc, intents[rc.side], dt, null, null);
    this.armSpecial(sv, intents[sv.side]);
    this.ball.x = sv.x + 0.3 * (sv.side === 0 ? 1 : -1);
    this.ball.y = sv.y;
    this.ball.z = 1.0;
    this.serveTimer += dt;
    const it = intents[sv.side];
    // Garde-fou : lancer automatique après 7 s d'attente.
    if ((it.press && this.phaseT > 0.35) || this.serveTimer > 7) {
      this.phase = 'toss';
      this.phaseT = 0;
      this.ball.z = TOSS_Z0;
      this.ball.vz = TOSS_VZ;
      this.ball.vx = this.ball.vy = 0;
      this.emit({ t: 'toss', by: sv.side });
    }
  }

  private stepToss(intents: [Intent, Intent], dt: number): void {
    const sv = this.server;
    const rc = this.receiver;
    movePlayer(rc, intents[rc.side], dt, null, null);
    this.armSpecial(sv, intents[sv.side]);
    const b = this.ball;
    b.vz -= 9.81 * dt;
    b.z += b.vz * dt;
    const it = intents[sv.side];
    if (it.press && this.phaseT > 0.12) {
      this.hitServe(sv, it.press, it);
      return;
    }
    if (b.z < TOSS_Z0 - 0.1 && b.vz < 0) {
      // Balle relancée sans frappe : on recommence le lancer.
      this.emit({ t: 'let' });
      this.startServe();
      this.phaseT = 0.3;
    }
  }

  private hitServe(sv: PlayerRt, type: ShotType, it: Intent): void {
    const b = this.ball;
    const dz = Math.abs(b.z - IDEAL_TOSS_Z);
    const q = clamp(1 - dz / 1.15, 0, 1) * (b.vz < 1.2 ? 1 : 0.85);
    const special = sv.armed ? sv.def.special : null;
    const plan = planServe({ side: sv.side, deuce: this.deuce, type, aimX: it.aimX, q, stats: sv.stats, skill: sv.skill, special }, this.rng);
    if (this.faults === 0) sv.st.firstServes++;
    this.launch(sv, plan, { x: b.x, y: b.y, z: Math.max(2.2, b.z) }, q);
    b.serve = true;
    sv.st.maxServe = Math.max(sv.st.maxServe, b.speed0);
    this.phase = 'rally';
    this.phaseT = 0;
  }

  /** Envoie la balle selon un plan résolu. */
  private launch(p: PlayerRt, plan: ShotPlan, from: { x: number; y: number; z: number }, q: number): void {
    const b = this.ball;
    const v = solveShot(from, plan, this.surf);
    Object.assign(b, {
      x: from.x, y: from.y, z: from.z, vx: v.vx, vy: v.vy, vz: v.vz,
      spin: plan.spin, mods: plan.mods, hitter: p.side, bounces: 0, firstBounce: null,
      serve: false, live: true, special: plan.special, heavy: plan.heavy, push: plan.push,
      speed0: Math.hypot(v.vx, v.vy, v.vz),
    });
    p.swingT = 0.32;
    p.swingKind = plan.kind;
    p.swingHand = plan.kind === 'service' || plan.kind === 'smash' ? 'coup-droit' : forehandSide(p, from.x);
    p.charge = null;
    if (plan.special) {
      p.armed = false;
      p.meter = 0;
      p.st.specials++;
    } else if (this.cfg.specials !== false) {
      const before = p.meter;
      p.meter = Math.min(100, p.meter + 1.5 + q * 3 + (q > 0.92 ? 4 : 0));
      if (before < 100 && p.meter >= 100) this.emit({ t: 'special-ready', by: p.side });
    }
    if (q > 0.92 && plan.kind !== 'plongeon') {
      p.st.perfects++;
      this.emit({ t: 'perfect', by: p.side });
    }
    this.sinceHit = 0;
    this.rally++;
    this.emit({ t: 'hit', by: p.side, kind: plan.kind, speed: b.speed0 * KMH, q });
  }

  private stepRally(intents: [Intent, Intent], dt: number): void {
    const b = this.ball;
    const strikerSide = other(b.hitter === -1 ? 0 : b.hitter);
    for (const p of this.players) {
      const it = intents[p.side];
      movePlayer(p, it, dt, null, null);
      this.armSpecial(p, it);
      if (p.side !== strikerSide) {
        p.charge = null;
        continue;
      }
      if (it.press && p.swingT <= 0 && p.diveT <= 0) {
        if (!p.charge) p.charge = { type: it.press, t: 0 };
        else p.charge.type = it.press;
      }
      if (p.charge) p.charge.t += dt;
    }
    const r = stepBall(b, this.surf);
    this.sinceHit += dt;
    if (r === 'net') {
      const hitter = b.hitter as Side;
      if (b.serve) this.fault();
      else this.endPoint(other(hitter), 'filet');
      return;
    }
    if (r === 'bounce') {
      if (this.onBounce()) return;
    }
    const striker = this.players[strikerSide];
    this.tryHit(striker, intents[strikerSide]);
    if (this.phase !== 'rally') return;
    // Garde-fous : balle sortie du décor ou échange bloqué.
    if (Math.abs(b.y) > HALF_L + 14 || Math.abs(b.x) > 16 || this.sinceHit > 9) {
      if (b.bounces === 0) {
        if (b.serve) this.fault();
        else this.endPoint(strikerSide, 'out');
      } else this.endPoint(b.hitter as Side, b.serve ? 'ace' : 'gagnant');
    }
  }

  /** Traite un rebond ; renvoie vrai si le point est terminé. */
  private onBounce(): boolean {
    const b = this.ball;
    const hitter = b.hitter as Side;
    if (b.bounces === 1) {
      b.firstBounce = { x: b.x, y: b.y };
      const good = b.serve
        ? inServiceBox(b.x, b.y, hitter, this.deuce)
        : inRallyArea(b.x, b.y, other(hitter));
      this.emit({ t: 'bounce', x: b.x, y: b.y, good });
      if (!good) {
        if (b.serve) this.fault();
        else this.endPoint(other(hitter), 'out');
        return true;
      }
      if (b.serve && this.faults === 0) this.server.st.firstServesIn++;
      return false;
    }
    this.emit({ t: 'bounce', x: b.x, y: b.y, good: true });
    if (b.bounces >= 2) {
      this.endPoint(hitter, b.serve ? 'ace' : 'gagnant');
      return true;
    }
    return false;
  }

  private tryHit(p: PlayerRt, it: Intent): void {
    const b = this.ball;
    if (p.swingT > 0 || p.diveT > 0) return;
    // La balle doit avoir franchi le filet.
    const onMySide = p.side === 0 ? b.y < 0 : b.y > 0;
    if (!onMySide) return;
    // Le retour de service doit laisser rebondir.
    if (b.serve && b.bounces === 0) return;
    const dx = b.x - p.x;
    const dy = b.y - p.y;
    const d = Math.hypot(dx, dy);
    const reach = reachOf(p);
    const overhead = b.z > 2.25 && b.z < 3.4 && Math.abs(p.y) < HALF_L - 1;
    const zOk = (b.z > 0.08 && b.z < 2.45) || overhead;
    const wants = p.charge !== null || (this.cfg.autoSwing?.[p.side] ?? false);
    if (!wants) return;
    // Volée : un joueur au fond laisse rebondir une balle encore haute.
    if (b.bounces === 0 && Math.abs(p.y) > SERVICE_Y + 1.5 && b.z > 1.25 && !overhead) return;
    if (d <= reach && zOk) {
      const type = p.charge?.type ?? 'lift';
      const chargeQ = p.charge ? clamp(p.charge.t / 0.42, 0, 1) : 0.4;
      const stretch = d / reach;
      const posQ = 1 - stretch * stretch * 0.7;
      // Frapper en pleine course ou contre une balle rapide dégrade la frappe.
      const run = Math.hypot(p.vx, p.vy) / 7;
      const pace = Math.max(0, Math.hypot(b.vx, b.vy) - 18) * 0.018;
      const q = clamp(chargeQ * 0.55 + posQ * 0.45 - b.heavy - run * 0.45 - pace, 0, 1);
      if (b.push > 0) {
        p.y += (p.side === 0 ? -1 : 1) * b.push;
        p.vy = 0;
      }
      this.strike(p, type, it, q, false);
      return;
    }
    // Plongeon : la balle passe hors de portée mais pas trop loin.
    if (p.charge && b.z < 1.6 && d > reach && d < reach + 1.5) {
      const passing = p.side === 0 ? b.vy < 0 && b.y < p.y + 0.2 : b.vy > 0 && b.y > p.y - 0.2;
      if (passing) {
        p.diveDir = Math.sign(dx) || 1;
        p.x += dx * 0.6;
        p.diveT = 0.9;
        this.strike(p, p.charge.type, it, 0.15, true);
      }
    }
  }

  private strike(p: PlayerRt, type: ShotType, it: Intent, q: number, dive: boolean): void {
    const b = this.ball;
    const special = p.armed && !dive ? p.def.special : null;
    const incoming = Math.hypot(b.vx, b.vy);
    const plan = planShot(
      { side: p.side, type, aimX: it.aimX, aimY: it.aimY, q, stats: p.stats, skill: p.skill, from: { x: b.x, y: b.y, z: b.z }, volley: b.bounces === 0, special, incoming },
      this.rng,
    );
    if (dive) {
      plan.kind = 'plongeon';
      plan.speed *= 0.6;
    }
    this.launch(p, plan, { x: b.x, y: b.y, z: Math.max(0.12, b.z) }, q);
  }

  private fault(): void {
    const sv = this.server;
    if (this.faults === 0) {
      this.faults = 1;
      this.emit({ t: 'fault', double: false });
      this.phase = 'dead';
      this.phaseT = 0;
      this.pendingServeOnly = true;
      return;
    }
    sv.st.doubleFaults++;
    this.emit({ t: 'fault', double: true });
    this.endPoint(other(sv.side), 'double-faute');
  }

  private pendingServeOnly = false;

  private endPoint(winner: Side, reason: PointReason): void {
    const loser = other(winner);
    const w = this.players[winner];
    const l = this.players[loser];
    w.st.points++;
    if (reason === 'ace') w.st.aces++;
    if (reason === 'gagnant') w.st.winners++;
    if (reason === 'out' || reason === 'filet') l.st.errors++;
    if (reason === 'ace' && this.rally > 1) reason = 'gagnant';
    this.longestRally = Math.max(this.longestRally, this.rally);
    this.lastPoint = { winner, reason };
    w.mood = 'joie';
    l.mood = 'rage';
    w.moodT = l.moodT = 1.2;
    this.faults = 0;
    this.pendingServeOnly = false;
    this.emit({ t: 'point', winner, reason });
    // Bonus de jauge pour un coup gagnant, petite consolation pour le perdant.
    if (this.cfg.specials !== false) {
      w.meter = Math.min(100, w.meter + (reason === 'gagnant' || reason === 'ace' ? 10 : 4));
      l.meter = Math.min(100, l.meter + 3);
    }
    if (this.cfg.drill) {
      this.phase = 'dead';
      this.phaseT = 0;
      return;
    }
    const ev = awardPoint(this.score, winner);
    if (ev === 'game' || ev === 'set' || ev === 'match') this.emit({ t: 'game', winner });
    if (ev === 'set' || ev === 'match') this.emit({ t: 'set', winner });
    if (ev === 'match') this.emit({ t: 'match', winner });
    this.phase = 'dead';
    this.phaseT = 0;
  }

  private stepDead(intents: [Intent, Intent], dt: number): void {
    for (const p of this.players) {
      p.charge = null;
      movePlayer(p, { ...intents[p.side], press: null }, dt, null, null);
    }
    const b = this.ball;
    if (b.live) {
      const r = stepBall(b, this.surf, dt, true);
      if (r === 'bounce' && b.bounces > 4) b.live = false;
    }
    const wait = this.pendingServeOnly ? 0.9 : 1.6;
    if (this.phaseT >= wait) {
      if (this.score.winner !== -1) {
        this.phase = 'over';
        return;
      }
      this.pendingServeOnly = false;
      this.startServe();
    }
  }

  /** Avance la simulation jusqu'à la fin du point en cours (ou d'une durée max). */
  runUntil(pred: () => boolean, intents: () => [Intent, Intent], maxSteps = 120 * 600): void {
    for (let i = 0; i < maxSteps && !pred(); i++) this.step(intents());
  }
}
