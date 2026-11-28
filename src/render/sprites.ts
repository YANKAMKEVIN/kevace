/**
 * Joueurs dessinés en vectoriel façon affiche : silhouette encrée, aplats et une
 * lumière douce. Animations procédurales : course, préparation, frappe, service,
 * plongeon, joie et dépit. Vu de dos (camp du bas) ou de face (camp du haut).
 */
import type { PlayerRt } from '../match/player';
import type { Camera } from './camera';
import { INK, SPECIAL_COLORS, shade } from './theme';

type Ctx = CanvasRenderingContext2D;
/** Exagération arcade de la taille des joueurs (lisibilité). */
export const PLAYER_SCALE = 1.3;

export interface PoseCtx {
  /** Phase du match pour ce joueur. */
  serving: 'idle' | 'toss' | null;
  tossZ: number;
  time: number;
}

function limb(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, w: number, col: string, ink: number): void {
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = w + ink * 2;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.strokeStyle = col;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function racket(ctx: Ctx, hx: number, hy: number, ang: number, s: number, ink: number, frame: string, glow: string | null): void {
  const len = s * 0.42;
  const hx2 = hx + Math.cos(ang) * len * 0.45;
  const hy2 = hy + Math.sin(ang) * len * 0.45;
  limb(ctx, hx, hy, hx2, hy2, s * 0.035, '#3a2a22', ink * 0.6);
  const cx = hx + Math.cos(ang) * len * 0.78;
  const cy = hy + Math.sin(ang) * len * 0.78;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(ang);
  if (glow) {
    ctx.shadowColor = glow;
    ctx.shadowBlur = s * 0.4;
  }
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.strokeStyle = INK;
  ctx.lineWidth = ink * 2 + s * 0.03;
  ctx.beginPath();
  ctx.ellipse(0, 0, len * 0.36, len * 0.25, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = frame;
  ctx.lineWidth = s * 0.03;
  ctx.stroke();
  // Cordage.
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = Math.max(0.5, s * 0.006);
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(i * len * 0.11, -len * 0.22);
    ctx.lineTo(i * len * 0.11, len * 0.22);
    ctx.moveTo(-len * 0.32, i * len * 0.08);
    ctx.lineTo(len * 0.32, i * len * 0.08);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawShadow(ctx: Ctx, cam: Camera, x: number, y: number, r: number, alpha: number): void {
  const p = cam.project(x, y, 0);
  ctx.fillStyle = `rgba(42,29,23,${alpha})`;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, r * p.s, r * p.s * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawPlayer(ctx: Ctx, cam: Camera, p: PlayerRt, pose: PoseCtx): void {
  const d = p.def;
  const c = d.colors;
  const foot = cam.project(p.x, p.y, 0);
  const s = foot.s * d.height * PLAYER_SCALE;
  const ink = Math.max(0.6, s * 0.018);
  const back = p.side === 0; // vu de dos
  // Droite du joueur à l'écran : vu de dos = droite écran.
  const rightDir = (back ? 1 : -1) * (d.lefty ? -1 : 1);
  drawShadow(ctx, cam, p.x, p.y, 0.45 * d.height * PLAYER_SCALE, 0.28);

  const speed = Math.hypot(p.vx, p.vy);
  const moving = Math.min(1, speed / 4);
  const phase = p.run * 3.2;
  const bob = Math.abs(Math.sin(phase)) * s * 0.03 * moving;
  const fx = foot.x;
  const fy = foot.y - bob;

  ctx.save();
  if (p.diveT > 0) {
    // Plongeon : corps basculé vers la balle.
    const k = Math.min(1, (0.9 - p.diveT) / 0.2);
    ctx.translate(fx, fy);
    ctx.rotate(p.diveDir * (back ? 1 : -1) * k * 1.2);
    ctx.translate(-fx, -fy);
  }
  if (p.armed) {
    const col = SPECIAL_COLORS[d.special] ?? '#ffe066';
    const g = ctx.createRadialGradient(fx, fy - s * 0.9, s * 0.1, fx, fy - s * 0.9, s * 1.1);
    g.addColorStop(0, col + 'aa');
    g.addColorStop(1, col + '00');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(fx, fy - s * 0.9, s * 0.8, s * 1.15, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const hipY = fy - s * 0.95;
  const shY = fy - s * 1.43;
  const headY = fy - s * 1.62;
  const hipW = s * 0.13;
  const shW = s * 0.2;
  // Jambes.
  const legSw = Math.sin(phase) * 0.45 * moving;
  const legW = s * 0.085;
  for (const k of [-1, 1]) {
    const a = legSw * k;
    const kx = fx + k * hipW * 0.8 + Math.sin(a) * s * 0.25;
    const ky = hipY + s * 0.45;
    const ax = fx + k * hipW * 0.9 + Math.sin(a * 1.4) * s * 0.42;
    const ay = fy - Math.max(0, Math.sin(a * 1.4 * k)) * s * 0.08;
    limb(ctx, fx + k * hipW * 0.7, hipY, kx, ky, legW, c.skin, ink);
    limb(ctx, kx, ky, ax, ay - s * 0.02, legW * 0.9, c.skin, ink);
    // Chaussure.
    ctx.fillStyle = '#fbf7ee';
    ctx.strokeStyle = INK;
    ctx.lineWidth = ink;
    ctx.beginPath();
    ctx.ellipse(ax, ay, s * 0.075, s * 0.045, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // Short / jupe.
  ctx.fillStyle = c.shorts;
  ctx.strokeStyle = INK;
  ctx.lineWidth = ink;
  ctx.beginPath();
  ctx.moveTo(fx - hipW * 1.3, hipY - s * 0.06);
  ctx.lineTo(fx + hipW * 1.3, hipY - s * 0.06);
  ctx.lineTo(fx + hipW * 1.55, hipY + s * 0.2);
  ctx.lineTo(fx - hipW * 1.55, hipY + s * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Bras et raquette selon l'action.
  const swingU = p.swingT > 0 ? 1 - p.swingT / 0.32 : -1;
  const handR = { x: fx + rightDir * shW, y: shY + s * 0.05 };
  let rAng: number; // angle de la raquette (radians, repère écran)
  let rHand: { x: number; y: number };
  let lHand = { x: fx - rightDir * shW * 1.1, y: shY + s * 0.35 };
  const fwd = back ? -1 : 1; // vers l'adversaire à l'écran (haut pour le joueur du bas)
  if (pose.serving === 'toss') {
    lHand = { x: fx - rightDir * shW * 0.6, y: shY - s * 0.45 };
    rHand = { x: fx + rightDir * shW * 1.1, y: shY - s * 0.15 };
    rAng = -Math.PI / 2 + rightDir * 0.9 - (back ? 0 : 0.2) + Math.PI;
  } else if (swingU >= 0 && (p.swingKind === 'service' || p.swingKind === 'smash' || (p.swingKind === 'special' && pose.serving !== null))) {
    const a = -Math.PI / 2 + rightDir * (1.6 - swingU * 3.2);
    rHand = { x: fx + rightDir * shW * 0.4 + Math.cos(a) * s * 0.3, y: shY - s * 0.25 + Math.sin(a) * s * 0.2 };
    rAng = a;
  } else if (swingU >= 0) {
    // Coup droit / revers : arc horizontal de l'arrière vers l'avant.
    const sideK = p.swingHand === 'coup-droit' ? rightDir : -rightDir;
    const u = swingU;
    const ang = (1 - u) * 1.9 - 0.9; // de l'arrière (+) vers l'avant (-)
    const reach = s * 0.42;
    rHand = { x: fx + sideK * (shW * 0.6 + Math.cos(ang) * reach * 0.6), y: shY + s * 0.28 + fwd * Math.sin(-ang) * s * 0.18 - (p.swingKind === 'lob' ? u * s * 0.3 : 0) };
    rAng = sideK > 0 ? -ang * 0.8 - 0.2 : Math.PI + ang * 0.8 + 0.2;
    if (p.swingHand === 'revers') lHand = { x: rHand.x - sideK * s * 0.06, y: rHand.y + s * 0.02 };
  } else if (p.mood === 'joie' && p.moodT > 0) {
    rHand = { x: fx + rightDir * shW * 0.9, y: shY - s * 0.5 };
    rAng = -Math.PI / 2 + rightDir * 0.3;
    lHand = { x: fx - rightDir * shW * 1.3, y: shY - s * 0.05 };
  } else if (p.charge) {
    // Préparation : raquette armée en arrière, côté coup droit.
    const k = Math.min(1, p.charge.t / 0.4);
    rHand = { x: fx + rightDir * (shW * 1.4 + k * s * 0.1), y: shY + s * 0.18 };
    rAng = rightDir > 0 ? 0.2 + k * 0.9 * (back ? 1 : -1) : Math.PI - 0.2 - k * 0.9 * (back ? 1 : -1);
    lHand = { x: fx - rightDir * shW * 0.2, y: shY + s * 0.25 };
  } else {
    // Position d'attente : raquette devant le corps.
    const wob = Math.sin(pose.time * 6 + p.side) * 0.05;
    rHand = { x: fx + rightDir * shW * 0.5, y: shY + s * 0.38 };
    rAng = -Math.PI / 2 - rightDir * (0.5 + wob) + (back ? 0 : Math.PI);
    lHand = { x: fx - rightDir * shW * 0.2, y: shY + s * 0.38 };
  }
  const armW = s * 0.07;
  const glow = p.charge && p.charge.t > 0.35 ? '#fff3b0' : p.armed ? SPECIAL_COLORS[d.special] ?? null : null;
  // Bras arrière (dessiné avant le torse si vu de face côté opposé).
  limb(ctx, fx - rightDir * shW, shY + s * 0.04, lHand.x, lHand.y, armW, c.skin, ink);
  // Torse.
  ctx.fillStyle = c.shirt;
  ctx.strokeStyle = INK;
  ctx.lineWidth = ink;
  ctx.beginPath();
  ctx.moveTo(fx - shW * 1.05, shY - s * 0.02);
  ctx.quadraticCurveTo(fx, shY - s * 0.08, fx + shW * 1.05, shY - s * 0.02);
  ctx.lineTo(fx + hipW * 1.25, hipY);
  ctx.lineTo(fx - hipW * 1.25, hipY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Lumière et liseré.
  ctx.fillStyle = shade(c.shirt, 0.22);
  ctx.globalAlpha = 0.6;
  ctx.beginPath();
  ctx.moveTo(fx - shW * 0.9, shY + s * 0.02);
  ctx.lineTo(fx - shW * 0.2, shY + s * 0.0);
  ctx.lineTo(fx - hipW * 0.6, hipY - s * 0.04);
  ctx.lineTo(fx - hipW * 1.1, hipY - s * 0.04);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = c.accent;
  ctx.fillRect(fx - hipW * 1.2, hipY - s * 0.09, hipW * 2.4, s * 0.035);
  // Bras de frappe + raquette.
  const shoulder = { x: handR.x, y: shY + s * 0.04 };
  limb(ctx, shoulder.x, shoulder.y, rHand.x, rHand.y, armW, c.skin, ink);
  racket(ctx, rHand.x, rHand.y, rAng, s, ink, c.accent, glow);
  // Tête.
  drawHead(ctx, fx, headY, s, ink, p, back);
  ctx.restore();
}

function drawHead(ctx: Ctx, x: number, y: number, s: number, ink: number, p: PlayerRt, back: boolean): void {
  const c = p.def.colors;
  const r = s * 0.13;
  const tilt = p.mood === 'rage' && p.moodT > 0 ? Math.sin(p.moodT * 20) * r * 0.15 : 0;
  ctx.save();
  ctx.translate(tilt, p.mood === 'rage' && p.moodT > 0 ? r * 0.25 : 0);
  // Cou.
  ctx.fillStyle = c.skin;
  ctx.fillRect(x - r * 0.35, y + r * 0.6, r * 0.7, r * 0.6);
  // Chignon / tresse derrière.
  ctx.fillStyle = c.hair;
  ctx.strokeStyle = INK;
  ctx.lineWidth = ink;
  if (p.def.hair === 'chignon') {
    ctx.beginPath();
    ctx.arc(x, y - r * 1.05, r * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  if (p.def.hair === 'tresse' && back) {
    ctx.beginPath();
    ctx.ellipse(x + r * 0.2, y + r * 1.5, r * 0.28, r * 0.9, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // Visage.
  ctx.fillStyle = c.skin;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Cheveux.
  ctx.fillStyle = c.hair;
  ctx.beginPath();
  if (back) {
    ctx.arc(x, y, r, Math.PI * 0.95, Math.PI * 2.05);
    ctx.lineTo(x + r, y + r * 0.45);
    ctx.quadraticCurveTo(x, y + r * 0.75, x - r, y + r * 0.45);
  } else if (p.def.hair === 'carre') {
    ctx.arc(x, y - r * 0.05, r * 1.08, Math.PI, Math.PI * 2);
    ctx.lineTo(x + r * 1.08, y + r * 0.6);
    ctx.lineTo(x + r * 0.7, y + r * 0.6);
    ctx.lineTo(x + r * 0.7, y - r * 0.2);
    ctx.lineTo(x - r * 0.7, y - r * 0.2);
    ctx.lineTo(x - r * 0.7, y + r * 0.6);
    ctx.lineTo(x - r * 1.08, y + r * 0.6);
  } else {
    ctx.arc(x, y - r * 0.08, r * 1.02, Math.PI * 1.02, Math.PI * 1.98);
    ctx.quadraticCurveTo(x, y - r * 0.55, x - r, y - r * 0.2);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (p.def.hair === 'boucles') {
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + (i / 6) * Math.PI;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.95, r * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (p.def.hair === 'barbe' && !back) {
    ctx.beginPath();
    ctx.arc(x, y + r * 0.2, r * 0.85, 0.1, Math.PI - 0.1);
    ctx.fill();
  }
  // Bandeau / bandana / casquette.
  if (p.def.hair === 'bandeau' || p.def.hair === 'bandana' || p.def.hair === 'court') {
    if (p.def.hair !== 'court') {
      ctx.fillStyle = c.accent;
      ctx.fillRect(x - r * 1.02, y - r * 0.55, r * 2.04, r * 0.32);
      if (back) {
        ctx.beginPath();
        ctx.moveTo(x + r * 0.2, y - r * 0.4);
        ctx.lineTo(x + r * 0.7, y + r * 0.5);
        ctx.lineTo(x + r * 0.4, y + r * 0.55);
        ctx.fill();
      }
    }
  }
  if (p.def.id === 'mira') {
    ctx.fillStyle = c.accent;
    ctx.beginPath();
    ctx.ellipse(x, y - r * 0.55, r * 1.1, r * 0.4, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (!back) ctx.fillRect(x - r * 1.3, y - r * 0.6, r * 1.4, r * 0.15);
  }
  // Traits du visage (vu de face).
  if (!back) {
    ctx.fillStyle = INK;
    const joy = p.mood === 'joie' && p.moodT > 0;
    for (const k of [-1, 1]) {
      ctx.beginPath();
      if (joy) ctx.arc(x + k * r * 0.38, y + r * 0.05, r * 0.14, Math.PI, 0);
      else ctx.ellipse(x + k * r * 0.38, y + r * 0.05, r * 0.09, r * 0.13, 0, 0, Math.PI * 2);
      if (joy) ctx.stroke();
      else ctx.fill();
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = ink * 0.9;
    ctx.beginPath();
    if (joy) ctx.arc(x, y + r * 0.35, r * 0.3, 0.2, Math.PI - 0.2);
    else {
      ctx.moveTo(x - r * 0.18, y + r * 0.48);
      ctx.lineTo(x + r * 0.18, y + r * 0.48);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(228,87,46,0.35)';
    for (const k of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(x + k * r * 0.6, y + r * 0.35, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
