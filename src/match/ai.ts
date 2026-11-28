/**
 * Intelligence des adversaires : anticipation de la trajectoire, placement,
 * choix du coup selon le style, service et coup signature. Produit des Intent
 * comme un joueur humain : l'IA ne triche pas sur les règles.
 */
import { HALF_L, HALF_W, SERVICE_Y } from './constants';
import { predict } from './ball';
import { IDLE, type Intent, type ShotType } from './types';
import { other, type Side } from './scoring';
import { maxSpeed, reachOf, type PlayerRt } from './player';
import type { MatchEngine } from './engine';
import { Rng } from '../core/rng';
import { clamp } from '../core/math';

export interface Brain {
  side: Side;
  rng: Rng;
  /** Compteur de frappes vu (détection d'un nouveau coup adverse). */
  seenRally: number;
  hitAt: number;
  target: { x: number; y: number } | null;
  interceptT: number;
  err: { x: number; y: number };
  pressed: boolean;
  shot: ShotType;
  aimX: number;
  aimY: number;
  useSpecial: boolean;
  goNet: boolean;
  serveWait: number;
  tossZ: number;
}

export function newBrain(side: Side, seed: number): Brain {
  return {
    side, rng: new Rng(seed), seenRally: -1, hitAt: 0, target: null, interceptT: 0,
    err: { x: 0, y: 0 }, pressed: false, shot: 'lift', aimX: 0, aimY: 0.5, useSpecial: false,
    goNet: false, serveWait: 0, tossZ: 2.95,
  };
}

function moveTo(p: PlayerRt, tx: number, ty: number): { mx: number; my: number } {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.08) return { mx: 0, my: 0 };
  const k = clamp(d / 0.5, 0.15, 1) / d;
  const dirY = p.side === 0 ? 1 : -1;
  return { mx: dx * k, my: dy * k * dirY };
}

/** Meilleur point d'interception sur la trajectoire prévue. */
export function intercept(eng: MatchEngine, p: PlayerRt, preferVolley: boolean): { x: number; y: number; t: number; z: number } | null {
  const b = eng.ball;
  const pts = predict(b, eng.surf, 3.2, 2);
  const spd = maxSpeed(p);
  const reach = reachOf(p) * 0.65;
  let fallback: { x: number; y: number; t: number; z: number } | null = null;
  let best: { x: number; y: number; t: number; z: number; score: number } | null = null;
  for (const s of pts) {
    const mine = p.side === 0 ? s.y < -0.3 : s.y > 0.3;
    if (!mine) continue;
    if (b.serve && s.bounces === 0) continue;
    if (s.bounces >= 2) break;
    if (s.z < 0.15 || s.z > 2.3) continue;
    const travel = Math.max(0, Math.hypot(s.x - p.x, s.y - p.y) - reach);
    const can = travel <= spd * Math.max(0, s.t - 0.06);
    fallback = { x: s.x, y: s.y, t: s.t, z: s.z };
    if (!can) continue;
    // Hauteur confortable, rebond déjà passé (ou volée si on est au filet).
    let score = -Math.abs(s.z - 0.95);
    if (s.bounces === 0) score += preferVolley ? 0.8 : -1.2;
    score -= s.t * 0.15;
    if (!best || score > best.score) best = { x: s.x, y: s.y, t: s.t, z: s.z, score };
  }
  return best ?? fallback;
}

function chooseShot(br: Brain, eng: MatchEngine, me: PlayerRt, contactY: number): void {
  const opp = eng.players[other(me.side)];
  const r = br.rng;
  const style = me.def.style;
  const oppAtNet = Math.abs(opp.y) < SERVICE_Y + 0.5;
  const oppDeep = Math.abs(opp.y) > HALF_L - 0.5;
  const shortBall = Math.abs(contactY) < SERVICE_Y + 1.5;
  br.shot = 'lift';
  br.aimY = r.range(0.2, 1);
  // Viser loin de l'adversaire, avec une part d'imprévu.
  const away = opp.x > 0.4 ? -1 : opp.x < -0.4 ? 1 : r.chance(0.5) ? 1 : -1;
  br.aimX = clamp(away * r.range(0.45, 1) + r.gauss() * 0.25, -1, 1);
  if (oppAtNet) {
    if (r.chance(style === 'magicien' || style === 'toucher' ? 0.5 : 0.3)) br.shot = 'lob';
    else br.aimY = r.range(-0.2, 0.4);
  } else if (oppDeep && r.chance(style === 'toucher' ? 0.28 : style === 'magicien' ? 0.18 : 0.06)) {
    br.shot = 'slice';
    br.aimY = -1;
  } else if (r.chance(style === 'toucher' || style === 'service-volee' ? 0.35 : style === 'defense' ? 0.2 : 0.1)) {
    br.shot = 'slice';
  }
  const netter = style === 'service-volee' ? 0.7 : style === 'toucher' || style === 'polyvalent' ? 0.3 : 0.1;
  br.goNet = shortBall && r.chance(netter);
  br.useSpecial = me.meter >= 100 && r.chance(0.6 * me.skill);
}

export function aiIntent(br: Brain, eng: MatchEngine): Intent {
  const me = eng.players[br.side];
  const b = eng.ball;
  const r = br.rng;
  const it: Intent = { ...IDLE };
  const skill = me.skill;
  const dirY = me.side === 0 ? -1 : 1;

  if (eng.phase === 'serve' || eng.phase === 'toss') {
    if (eng.score.server === me.side) {
      if (eng.phase === 'serve') {
        if (br.serveWait <= 0) {
          br.serveWait = r.range(0.7, 1.3);
          br.tossZ = 2.95 + r.gauss() * 0.4 * clamp(1.35 - skill, 0.15, 1);
          const second = eng.faults === 1;
          br.shot = second ? (r.chance(0.7) ? 'lob' : 'slice') : me.def.style === 'canonnier' || r.chance(0.55) ? 'lift' : r.chance(0.5) ? 'slice' : 'lob';
          br.aimX = r.pick([-1, -0.2, 0.3, 1]);
          br.useSpecial = !second && me.meter >= 100 && r.chance(0.5);
        }
        br.serveWait -= 1 / 120;
        if (br.useSpecial) it.special = true;
        if (br.serveWait <= 0) it.press = br.shot;
      } else if (b.vz < 0 && b.z <= br.tossZ) {
        it.press = br.shot;
        it.aimX = br.aimX;
        br.serveWait = 0;
      }
      it.aimX = br.aimX;
      return it;
    }
    // Retourneur : se placer légèrement derrière la ligne, dans l'axe du carré.
    br.seenRally = -1;
    const spot = eng.serveSpot();
    const tx = -Math.sign(spot.x) * (2.1 + (me.def.style === 'defense' ? 0.2 : 0));
    const ty = dirY * (HALF_L + (eng.server.stats.serve > 8 ? 1.8 : 0.9));
    Object.assign(it, moveTo(me, tx, ty));
    return it;
  }

  if (eng.phase === 'dead' || eng.phase === 'over') {
    br.goNet = false;
    br.seenRally = -1;
    Object.assign(it, moveTo(me, me.x * 0.9, me.y));
    return it;
  }

  // Échange.
  const mustHit = eng.striker === me.side;
  if (!mustHit) {
    br.pressed = false;
    br.target = null;
    // Replacement : au filet si on monte, sinon au centre du fond de court.
    const atNet = br.goNet;
    const hx = clamp(b.x * 0.3, -HALF_W * 0.5, HALF_W * 0.5);
    const hy = dirY * (atNet ? SERVICE_Y - 2.4 : HALF_L + 0.7);
    Object.assign(it, moveTo(me, hx, hy));
    return it;
  }

  if (br.seenRally !== eng.rally) {
    br.seenRally = eng.rally;
    br.hitAt = eng.time;
    br.pressed = false;
    br.target = null;
    const sloppy = clamp(1.3 - skill, 0.05, 0.9);
    br.err = { x: r.gauss() * 0.45 * sloppy, y: r.gauss() * 0.5 * sloppy };
  }
  const react = clamp(0.34 - skill * 0.2, 0.06, 0.3);
  if (eng.time - br.hitAt < react) {
    return it;
  }
  if (!br.target || (eng.time - br.hitAt) % 0.25 < 1 / 120) {
    const ic = intercept(eng, me, br.goNet || Math.abs(me.y) < SERVICE_Y);
    if (ic) {
      const side = me.def.lefty ? -1 : 1;
      const off = (me.side === 0 ? -1 : 1) * side * 0.55;
      br.target = { x: ic.x + off + br.err.x, y: ic.y + dirY * 0.15 + br.err.y };
      br.interceptT = eng.time + ic.t;
      if (!br.pressed) chooseShot(br, eng, me, ic.y);
    }
  }
  if (br.target) Object.assign(it, moveTo(me, br.target.x, br.target.y));
  const lead = 0.12 + 0.36 * clamp(skill, 0, 1.1);
  const tLeft = br.interceptT - eng.time;
  if (!br.pressed && br.target && tLeft < lead) {
    br.pressed = true;
    it.press = br.shot;
    if (br.useSpecial) it.special = true;
  }
  it.hold = br.pressed;
  it.aimX = br.aimX;
  it.aimY = br.aimY;
  return it;
}

/** Assistance de placement pour un humain : se déplace vers l'interception, sans frapper. */
export function assistMove(eng: MatchEngine, side: Side): { mx: number; my: number } {
  const me = eng.players[side];
  if (eng.phase !== 'rally' || eng.striker !== side) return { mx: 0, my: 0 };
  const ic = intercept(eng, me, Math.abs(me.y) < SERVICE_Y);
  if (!ic) return { mx: 0, my: 0 };
  const off = (side === 0 ? -1 : 1) * (me.def.lefty ? -1 : 1) * 0.55;
  return moveTo(me, ic.x + off, ic.y + (side === 0 ? -0.15 : 0.15));
}
