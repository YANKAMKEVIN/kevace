/**
 * Conception des coups : à partir du type de frappe, de la visée, de la qualité de
 * frappe et des statistiques, on choisit une cible et une vitesse, puis on résout la
 * trajectoire exacte (même intégrateur que la simulation) pour atteindre la cible.
 */
import { DT, HALF_L, HALF_W, NET_H, SERVICE_Y } from './constants';
import { stepBall } from './ball';
import { NO_MODS, newBall, type BallMods, type BallState, type ShotKind, type ShotType } from './types';
import type { Side } from './scoring';
import type { SpecialKind, Stats } from '../data/players';
import type { SurfaceDef } from '../data/venues';
import type { Rng } from '../core/rng';
import { clamp } from '../core/math';

export interface ShotPlan {
  kind: ShotKind;
  target: { x: number; y: number };
  /** Vitesse horizontale visée (m/s). */
  speed: number;
  spin: number;
  mods: BallMods;
  heavy: number;
  push: number;
  /** Hauteur minimale de passage au-dessus du filet. */
  clearance: number;
  special: boolean;
}

export interface ShotInput {
  side: Side;
  type: ShotType;
  /** Visée : x écran ∈ [-1, 1], profondeur ∈ [-1, 1]. */
  aimX: number;
  aimY: number;
  /** Qualité de frappe ∈ [0, 1]. */
  q: number;
  stats: Stats;
  /** Habileté globale (1 = joueur humain de référence). */
  skill: number;
  from: { x: number; y: number; z: number };
  /** La balle n'a pas encore rebondi (volée). */
  volley: boolean;
  special: SpecialKind | null;
  /** Vitesse de la balle reçue (m/s). */
  incoming: number;
}

/** Direction « vers l'adversaire » : +1 si le frappeur est en bas (camp 0). */
export const fwd = (side: Side): number => (side === 0 ? 1 : -1);

export function planShot(inp: ShotInput, rng: Rng): ShotPlan {
  const { stats: s, q, side } = inp;
  const f = fwd(side);
  const nearNet = Math.abs(inp.from.y) < SERVICE_Y - 0.5;
  const powerF = 0.78 + 0.22 * q;
  let kind: ShotKind = inp.type;
  let speed: number;
  let spin: number;
  let depth: number; // distance au filet côté adverse
  let clearance = 0.12;
  let mods: BallMods = { ...NO_MODS };
  let heavy = 0;
  let push = 0;
  const aimX = clamp(inp.aimX, -1, 1);
  const aimY = clamp(inp.aimY, -1, 1);
  let tx = aimX * (HALF_W - 0.42);

  if (inp.from.z > 2.25 && inp.type !== 'lob') {
    kind = 'smash';
    speed = (24 + s.power * 1.3) * powerF;
    spin = 0;
    depth = 7.5 + aimY * 2.5;
    clearance = 0.05;
  } else if (inp.type === 'lob') {
    speed = 9.5 + s.touch * 0.25;
    spin = 0.25 + s.spin * 0.02;
    depth = HALF_L - 1.4 + aimY * 0.6;
    clearance = 2.6;
  } else if (inp.type === 'slice' && aimY < -0.45) {
    kind = 'amorti';
    speed = 7 + s.touch * 0.25;
    spin = -0.8;
    depth = 2.2 + (1 - s.touch / 10) * 1.2;
    clearance = 0.18;
  } else if (inp.type === 'slice') {
    speed = (14 + s.power * 0.85) * powerF;
    spin = -(0.35 + s.spin * 0.045);
    depth = 9.2 + aimY * 1.5;
    clearance = 0.2;
  } else {
    speed = (17 + s.power * 1.3) * powerF;
    spin = 0.3 + s.spin * 0.06;
    depth = 9.3 + aimY * 1.6;
  }
  if (inp.volley && nearNet && kind !== 'smash' && kind !== 'lob') {
    // Volée : plus de toucher que de puissance, angles plus courts.
    speed = Math.min(speed, 14 + s.touch * 0.9);
    spin = -0.3;
    depth = kind === 'amorti' ? 2 : 6.5 + aimY * 2.5;
    tx = aimX * (HALF_W - 0.35);
  }

  let special = false;
  if (inp.special) {
    special = true;
    kind = 'special';
    clearance = 0.15;
    switch (inp.special) {
      case 'eclair':
        speed = 33;
        spin = 0.1;
        depth = HALF_L - 1.2;
        heavy = 0.25;
        break;
      case 'flamme':
        speed = 29;
        spin = 0.5;
        depth = HALF_L - 0.9;
        heavy = 0.3;
        push = 1.6;
        break;
      case 'mirage':
        speed = 24;
        spin = 0.4;
        depth = HALF_L - 1.4;
        mods = { ...mods, curve: -Math.sign(aimX || 1) * 9 };
        tx = aimX * (HALF_W - 0.6);
        heavy = 0.15;
        break;
      case 'vague':
        speed = 22;
        spin = -0.6;
        depth = HALF_L - 2;
        mods = { ...mods, bounceMul: 0.35, skidMul: 1.15 };
        heavy = 0.3;
        break;
      case 'rebond':
        speed = 22;
        spin = 0.95;
        depth = HALF_L - 2.4;
        mods = { ...mods, bounceMul: 1.55, skidMul: 1.1 };
        heavy = 0.25;
        break;
      case 'feinte':
        speed = 12;
        spin = -0.3;
        depth = 2.4;
        mods = { ...mods, dip: 12 };
        clearance = 0.5;
        heavy = 0.2;
        break;
      case 'seisme':
        speed = 37;
        spin = 0;
        depth = HALF_L - 1.6;
        heavy = 0.5;
        break;
      case 'plume':
        speed = 11;
        spin = 0.5;
        depth = HALF_L - 1;
        clearance = 3;
        mods = { ...mods, runAway: Math.sign(aimX || 1) * 6 };
        heavy = 0.2;
        break;
    }
  }

  // Dispersion : qualité de frappe, contrôle, vitesse reçue, habileté.
  const ctrl = 1.15 - s.control * 0.055;
  const pace = 1 + Math.max(0, inp.incoming - 18) * 0.025;
  const risk = 0.75 + (speed / 26) * 0.45;
  const sigma = (0.28 + (1 - q) * 1.45) * ctrl * pace * risk * clamp(1.65 - inp.skill, 0.35, 1.6) * (special ? 0.4 : 1);
  tx += rng.gauss() * sigma;
  depth += rng.gauss() * sigma * 1.2;
  return {
    kind,
    target: { x: tx, y: f * depth },
    speed,
    spin,
    mods,
    heavy,
    push,
    clearance: Math.max(0.02, clearance + rng.gauss() * sigma * 0.12),
    special,
  };
}

/** Distance horizontale de vol jusqu'au premier rebond, et position du rebond. */
function flight(from: { x: number; y: number; z: number }, vx: number, vy: number, vz: number, spin: number, mods: BallMods, surf: SurfaceDef) {
  const b: BallState = { ...newBall(), x: from.x, y: from.y, z: from.z, vx, vy, vz, spin, mods };
  let netZ = Infinity;
  for (let i = 0; i < 900; i++) {
    const py = b.y;
    const pz = b.z;
    const r = stepBall(b, surf, DT, true);
    if ((py < 0) !== (b.y < 0) && netZ === Infinity) {
      const k = py / (py - b.y);
      netZ = pz + (b.z - pz) * k;
    }
    if (r === 'bounce') return { x: b.x, y: b.y, netZ };
  }
  return { x: b.x, y: b.y, netZ };
}

export interface Solved {
  vx: number;
  vy: number;
  vz: number;
  /** Hauteur prévue au passage du filet. */
  netZ: number;
}

/** Résout la vitesse initiale pour atteindre la cible du plan. */
export function solveShot(from: { x: number; y: number; z: number }, plan: ShotPlan, surf: SurfaceDef): Solved {
  let speed = plan.speed;
  let aim = { ...plan.target };
  let best: Solved = { vx: 0, vy: 0, vz: 0, netZ: 0 };
  for (let attempt = 0; attempt < 7; attempt++) {
    for (let corr = 0; corr < 3; corr++) {
      const dx = aim.x - from.x;
      const dy = aim.y - from.y;
      const D = Math.hypot(dx, dy) || 1;
      const vx = (speed * dx) / D;
      const vy = (speed * dy) / D;
      let lo = -25;
      let hi = 30;
      let res = flight(from, vx, vy, 0, plan.spin, plan.mods, surf);
      for (let i = 0; i < 18; i++) {
        const mid = (lo + hi) / 2;
        res = flight(from, vx, vy, mid, plan.spin, plan.mods, surf);
        const along = ((res.x - from.x) * dx + (res.y - from.y) * dy) / D;
        if (along < D) lo = mid;
        else hi = mid;
      }
      const vz = (lo + hi) / 2;
      res = flight(from, vx, vy, vz, plan.spin, plan.mods, surf);
      best = { vx, vy, vz, netZ: res.netZ };
      // Correction latérale (balles courbes, traînée).
      const ex = res.x - plan.target.x;
      if (Math.abs(ex) < 0.05) break;
      aim = { x: aim.x - ex, y: aim.y };
    }
    if (best.netZ >= NET_H + plan.clearance) return best;
    speed *= 0.9;
    if (speed < plan.speed * 0.55) break;
  }
  return best;
}

/** Plan de service : cible dans le carré de service en diagonale. */
export interface ServeInput {
  side: Side;
  deuce: boolean;
  type: ShotType;
  aimX: number;
  q: number;
  stats: Stats;
  skill: number;
  special: SpecialKind | null;
}

export function planServe(inp: ServeInput, rng: Rng): ShotPlan {
  const f = fwd(inp.side);
  // Carré visé : x < 0 si (camp 0 et égalité) ou (camp 1 et avantage).
  const neg = inp.side === 0 ? inp.deuce : !inp.deuce;
  const boxSign = neg ? -1 : 1;
  // aimX écran : vers l'extérieur du carré = large, vers le centre = au T.
  const outward = clamp(inp.aimX * boxSign, -1, 1);
  const tx = boxSign * (HALF_W / 2 + outward * (HALF_W / 2 - 0.25));
  const base = 21 + inp.stats.serve * 1.55;
  let speed = base * (0.7 + 0.3 * inp.q);
  let spin = 0.1;
  let mods: BallMods = { ...NO_MODS };
  let clearance = 0.12;
  let depth = SERVICE_Y - 0.45;
  if (inp.type === 'lob') {
    // Kick : plus lent, très sûr, rebond haut.
    speed *= 0.78;
    spin = 0.75;
    clearance = 0.45;
    mods = { ...mods, bounceMul: 1.15 };
  } else if (inp.type === 'slice') {
    speed *= 0.88;
    spin = -0.35;
    mods = { ...mods, curve: boxSign * 3.5 };
    clearance = 0.2;
  }
  let heavy = 0.08 + inp.stats.serve * 0.015;
  let special = false;
  if (inp.special) {
    special = true;
    speed = 40;
    spin = 0;
    heavy = 0.45;
    clearance = 0.06;
    depth = SERVICE_Y - 0.5;
  }
  const risk = speed / 34;
  const typeRisk = inp.type === 'lob' ? 0.5 : inp.type === 'slice' ? 0.8 : 1;
  const sigma = (0.55 + (1 - inp.q) * 1.0) * risk * typeRisk * clamp(1.65 - inp.skill, 0.35, 1.6) * (1.12 - inp.stats.control * 0.03) * (special ? 0.3 : 1);
  return {
    kind: special ? 'special' : 'service',
    target: { x: tx + rng.gauss() * sigma, y: f * (depth + rng.gauss() * sigma) },
    speed,
    spin,
    mods,
    heavy,
    push: 0,
    clearance: Math.max(0.02, clearance + rng.gauss() * sigma * 0.15),
    special,
  };
}
