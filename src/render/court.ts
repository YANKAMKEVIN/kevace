/** Rendu statique du court (sol, lignes, couloirs, murs) dans un canevas hors écran. */
import { DOUBLES_HALF_W, HALF_L, HALF_W, SERVICE_Y } from '../match/constants';
import type { VenueDef } from '../data/venues';
import type { Camera } from './camera';
import { INK, mix, shade } from './theme';
import { Rng } from '../core/rng';

type Ctx = CanvasRenderingContext2D;

export function quad(ctx: Ctx, cam: Camera, pts: [number, number][], z = 0): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => {
    const p = cam.project(x, y, z);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
}

function line(ctx: Ctx, cam: Camera, x1: number, y1: number, x2: number, y2: number, w: number): void {
  // Ligne d'épaisseur réelle (en mètres) : quadrilatère au sol.
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * (w / 2);
  const ny = (dx / len) * (w / 2);
  quad(ctx, cam, [
    [x1 + nx, y1 + ny],
    [x2 + nx, y2 + ny],
    [x2 - nx, y2 - ny],
    [x1 - nx, y1 - ny],
  ]);
  ctx.fill();
}

export function drawGround(ctx: Ctx, cam: Camera, v: VenueDef): void {
  const pal = v.pal;
  // Aire extérieure : tout ce qui est sous le pied du mur du fond (aucun trou, quel que soit le format d'écran).
  const farY = cam.project(0, FAR, 0).y;
  ctx.fillStyle = pal.outer;
  ctx.fillRect(0, farY - 1, cam.vp.w, cam.vp.h - farY + 2);
  // Court (couloirs inclus).
  const W = DOUBLES_HALF_W;
  ctx.fillStyle = pal.court;
  quad(ctx, cam, [
    [-W - 0.9, -HALF_L - 3.2],
    [W + 0.9, -HALF_L - 3.2],
    [W + 0.9, HALF_L + 3.2],
    [-W - 0.9, HALF_L + 3.2],
  ]);
  ctx.fill();
  const rng = new Rng(7);
  if (v.surface === 'gazon') {
    // Bandes de tonte.
    for (let i = -8; i < 8; i++) {
      if (i % 2 === 0) continue;
      ctx.fillStyle = shade(pal.court, 0.07);
      quad(ctx, cam, [
        [-W - 0.9, i * 2],
        [W + 0.9, i * 2],
        [W + 0.9, i * 2 + 2],
        [-W - 0.9, i * 2 + 2],
      ]);
      ctx.fill();
    }
  } else if (v.surface === 'terre' || v.surface === 'sable') {
    // Grain de la terre battue.
    for (let i = 0; i < 900; i++) {
      const x = rng.range(-W - 0.9, W + 0.9);
      const y = rng.range(-HALF_L - 3.2, HALF_L + 3.2);
      const p = cam.project(x, y, 0);
      ctx.fillStyle = rng.chance(0.5) ? shade(pal.court, 0.12) : shade(pal.court, -0.12);
      ctx.globalAlpha = 0.35;
      ctx.fillRect(p.x, p.y, Math.max(1, p.s * 0.06), Math.max(1, p.s * 0.03));
    }
    ctx.globalAlpha = 1;
  } else {
    // Résine : léger voile au centre.
    const c = cam.project(0, 0, 0);
    const g = ctx.createRadialGradient(c.x, c.y, 10, c.x, c.y, c.s * 14);
    g.addColorStop(0, 'rgba(255,255,255,0.10)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    quad(ctx, cam, [
      [-W - 0.9, -HALF_L - 3.2],
      [W + 0.9, -HALF_L - 3.2],
      [W + 0.9, HALF_L + 3.2],
      [-W - 0.9, HALF_L + 3.2],
    ]);
    ctx.fill();
  }
  // Usure de fond de court (terre et gazon).
  if (v.surface !== 'dur' && v.surface !== 'moquette') {
    for (const sy of [-1, 1]) {
      const p = cam.project(0, sy * (HALF_L + 0.6), 0);
      const g = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, p.s * 3.2);
      g.addColorStop(0, v.surface === 'gazon' ? 'rgba(196,170,110,0.55)' : 'rgba(255,255,255,0.12)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(p.x - p.s * 4, p.y - p.s * 2, p.s * 8, p.s * 4);
    }
  }
  // Lignes.
  ctx.fillStyle = pal.line;
  const lw = 0.07;
  for (const x of [-DOUBLES_HALF_W, -HALF_W, HALF_W, DOUBLES_HALF_W]) line(ctx, cam, x, -HALF_L, x, HALF_L, lw);
  for (const y of [-HALF_L, HALF_L]) line(ctx, cam, -DOUBLES_HALF_W, y, DOUBLES_HALF_W, y, lw * 1.3);
  for (const y of [-SERVICE_Y, SERVICE_Y]) line(ctx, cam, -HALF_W, y, HALF_W, y, lw);
  line(ctx, cam, 0, -SERVICE_Y, 0, SERVICE_Y, lw);
  for (const y of [-HALF_L, HALF_L]) line(ctx, cam, 0, y, 0, y + (y < 0 ? 0.25 : -0.25), lw);
  drawLight(ctx, cam, farY);
  // Bandeaux de fond (mur arrière) : bas du décor.
  drawBackWall(ctx, cam, v);
  drawSideStands(ctx, cam, v);
  drawCourtside(ctx, cam, v);
}

/** Lumière de fin d'après-midi : clarté chaude d'un côté, ombre des tribunes au fond et au premier plan. */
function drawLight(ctx: Ctx, cam: Camera, farY: number): void {
  const { w, h } = cam.vp;
  const sun = ctx.createLinearGradient(0, farY, w, h);
  sun.addColorStop(0, 'rgba(255,236,190,0.16)');
  sun.addColorStop(0.55, 'rgba(255,236,190,0)');
  sun.addColorStop(1, 'rgba(42,20,12,0.16)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, farY, w, h - farY);
  // Ombre portée du mur et des tribunes du fond.
  const reach = cam.project(0, FAR - 4.2, 0).y - farY;
  const sh = ctx.createLinearGradient(0, farY, 0, farY + reach);
  sh.addColorStop(0, 'rgba(30,16,10,0.34)');
  sh.addColorStop(1, 'rgba(30,16,10,0)');
  ctx.fillStyle = sh;
  ctx.fillRect(0, farY, w, reach);
}

const SIDE_X = DOUBLES_HALF_W + 4.4;
const SIDE_ROWS = 5;
const FAR = HALF_L + 6.5;
const SIDE_SHIRTS = ['#f4ead2', '#e4572e', '#f2b632', '#2a8c8c', '#ffffff', '#f27ba6', '#3f8fd1'];
const SKINS = ['#f0c9a6', '#c98b5e', '#8d5a3a', '#5b3a25', '#eac2a0'];

/** Tribunes latérales : un muret décoré et cinq rangs de public de chaque côté, qui ferment le stade. */
function drawSideStands(ctx: Ctx, cam: Camera, v: VenueDef): void {
  const pal = v.pal;
  const near = cam.eyeY + 2.2;
  const rng = new Rng(v.id.length * 53 + 3);
  for (const sx of [-1, 1]) {
    // Fond sombre derrière le muret, jusqu'en haut des gradins seulement : au-dessus, le décor peint reste visible.
    const top0 = cam.project(sx * SIDE_X, near, 1.1);
    const top1 = cam.project(sx * SIDE_X, FAR, 1.1);
    const xo = sx * (SIDE_X + 0.5 + SIDE_ROWS * 0.95);
    const zo = 1.15 + SIDE_ROWS * 0.72 + 0.35;
    const out1 = cam.project(xo, FAR, zo);
    const out0 = cam.project(xo, near, zo);
    const edge = sx < 0 ? -60 : cam.vp.w + 60;
    ctx.fillStyle = shade(pal.crowd, -0.12);
    ctx.beginPath();
    ctx.moveTo(top0.x, top0.y);
    ctx.lineTo(top1.x, top1.y);
    ctx.lineTo(out1.x, out1.y);
    ctx.lineTo(out0.x, out0.y);
    ctx.lineTo(edge, out0.y);
    ctx.lineTo(edge, cam.vp.h + 60);
    ctx.lineTo(top0.x, cam.vp.h + 60);
    ctx.closePath();
    ctx.fill();
    // Public, du rang le plus haut au plus bas, du fond vers l'avant.
    for (let k = SIDE_ROWS - 1; k >= 0; k--) {
      const x = sx * (SIDE_X + 0.5 + k * 0.95);
      const z = 1.15 + k * 0.72;
      for (let y = FAR - 0.4; y > near; y -= 0.62) {
        if (rng.chance(0.07)) continue;
        const p = cam.project(x, y + rng.range(-0.1, 0.1), z);
        if (p.x < -30 || p.x > cam.vp.w + 30 || p.y > cam.vp.h + 30) continue;
        spectator(ctx, p.x, p.y, Math.max(1.4, p.s * 0.2), rng);
      }
    }
    // Muret : face tournée vers le court, liseré clair et frise d'éventails.
    ctx.fillStyle = shade(pal.deco1, -0.28);
    ctx.beginPath();
    for (const [y, z] of [[near, 0], [FAR, 0], [FAR, 1.1], [near, 1.1]] as const) {
      const p = cam.project(sx * SIDE_X, y, z);
      if (y === near && z === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = mix(pal.deco1, pal.deco2, 0.55);
    ctx.globalAlpha = 0.5;
    for (let y = FAR - 1.2; y > near; y -= 2.4) {
      const a = cam.project(sx * SIDE_X, y, 0.2);
      const b = cam.project(sx * SIDE_X, y, 0.9);
      ctx.lineWidth = Math.max(1, a.s * 0.05);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = pal.deco2;
    ctx.lineWidth = Math.max(1.5, top0.s * 0.07);
    ctx.beginPath();
    ctx.moveTo(top0.x, top0.y);
    ctx.lineTo(top1.x, top1.y);
    ctx.stroke();
  }
}

/** Un spectateur : épaules arrondies, tête, parfois un canotier (comme sur les affiches peintes). */
export function spectator(ctx: Ctx, x: number, y: number, r: number, rng: Rng): void {
  ctx.fillStyle = rng.pick(SIDE_SHIRTS);
  ctx.beginPath();
  ctx.moveTo(x - r, y + r * 2.2);
  ctx.lineTo(x - r, y + r * 0.7);
  ctx.quadraticCurveTo(x - r, y, x, y);
  ctx.quadraticCurveTo(x + r, y, x + r, y + r * 0.7);
  ctx.lineTo(x + r, y + r * 2.2);
  ctx.fill();
  ctx.fillStyle = rng.pick(SKINS);
  ctx.beginPath();
  ctx.arc(x, y - r * 0.45, r * 0.72, 0, Math.PI * 2);
  ctx.fill();
  if (rng.chance(0.22)) {
    ctx.fillStyle = '#f4ead2';
    ctx.beginPath();
    ctx.ellipse(x, y - r * 0.95, r * 1.05, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(x - r * 0.55, y - r * 1.45, r * 1.1, r * 0.5);
  }
}

/** Chaise d'arbitre sous son parasol : le bord du court d'un vrai tournoi. */
function drawCourtside(ctx: Ctx, cam: Camera, v: VenueDef): void {
  const pal = v.pal;
  const cx = -(DOUBLES_HALF_W + 2.3);
  const P = (x: number, y: number, z: number): { x: number; y: number; s: number } => cam.project(x, y, z);
  const base = P(cx, 0, 0);
  const s = base.s;
  // Ombre.
  ctx.fillStyle = 'rgba(30,16,10,0.25)';
  ctx.beginPath();
  ctx.ellipse(base.x + s * 0.3, base.y, s * 0.95, s * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  // Pieds et échelle.
  const seat = P(cx, 0, 1.75);
  ctx.strokeStyle = INK;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(2, s * 0.09);
  for (const dx of [-0.42, 0.42]) {
    const f = P(cx + dx, 0, 0);
    ctx.beginPath();
    ctx.moveTo(f.x, f.y);
    ctx.lineTo(seat.x + dx * s * 0.6, seat.y);
    ctx.stroke();
  }
  ctx.strokeStyle = '#f4ead2';
  ctx.lineWidth = Math.max(1.2, s * 0.05);
  for (const dx of [-0.42, 0.42]) {
    const f = P(cx + dx, 0, 0);
    ctx.beginPath();
    ctx.moveTo(f.x, f.y);
    ctx.lineTo(seat.x + dx * s * 0.6, seat.y);
    ctx.stroke();
  }
  for (let k = 1; k <= 3; k++) {
    const r = P(cx, 0, k * 0.42);
    const half = s * (0.42 - k * 0.04);
    ctx.beginPath();
    ctx.moveTo(r.x - half, r.y);
    ctx.lineTo(r.x + half, r.y);
    ctx.stroke();
  }
  // Siège et arbitre.
  ctx.fillStyle = INK;
  ctx.fillRect(seat.x - s * 0.36, seat.y - s * 0.08, s * 0.72, s * 0.14);
  ctx.fillStyle = '#f4ead2';
  ctx.fillRect(seat.x - s * 0.2, seat.y - s * 0.62, s * 0.4, s * 0.56);
  ctx.fillStyle = '#c98b5e';
  ctx.beginPath();
  ctx.arc(seat.x, seat.y - s * 0.78, s * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f4ead2';
  ctx.beginPath();
  ctx.ellipse(seat.x, seat.y - s * 0.9, s * 0.26, s * 0.07, 0, 0, Math.PI * 2);
  ctx.fill();
  // Parasol aux couleurs du tournoi.
  const top = P(cx, 0, 3.25);
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.2, s * 0.04);
  ctx.beginPath();
  ctx.moveTo(seat.x + s * 0.3, seat.y);
  ctx.lineTo(top.x + s * 0.3, top.y);
  ctx.stroke();
  const pr = s * 0.95;
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 ? pal.deco2 : pal.deco1;
    ctx.beginPath();
    ctx.moveTo(top.x + s * 0.3, top.y - pr * 0.42);
    ctx.lineTo(top.x + s * 0.3 - pr + (i * pr) / 3, top.y);
    ctx.lineTo(top.x + s * 0.3 - pr + ((i + 1) * pr) / 3, top.y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1, s * 0.035);
  ctx.beginPath();
  ctx.moveTo(top.x + s * 0.3 - pr, top.y);
  ctx.lineTo(top.x + s * 0.3, top.y - pr * 0.42);
  ctx.lineTo(top.x + s * 0.3 + pr, top.y);
  ctx.closePath();
  ctx.stroke();
}

function drawBackWall(ctx: Ctx, cam: Camera, v: VenueDef): void {
  const pal = v.pal;
  ctx.fillStyle = shade(pal.deco1, -0.15);
  quad(ctx, cam, [
    [-30, FAR],
    [30, FAR],
    [30, FAR],
    [-30, FAR],
  ]);
  const a = cam.project(-30, FAR, 0);
  const b = cam.project(30, FAR, 1.1);
  ctx.fillStyle = shade(pal.deco1, -0.2);
  ctx.fillRect(a.x, b.y, b.x - a.x, a.y - b.y);
  // Motifs Art déco sur le mur (éventails).
  const h = a.y - b.y;
  ctx.save();
  ctx.beginPath();
  ctx.rect(a.x, b.y, b.x - a.x, h);
  ctx.clip();
  ctx.strokeStyle = mix(pal.deco1, pal.deco2, 0.55);
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = Math.max(1, h * 0.06);
  const step = h * 2.2;
  for (let x = cam.vp.w / 2 - step * 20; x < cam.vp.w + step; x += step) {
    for (let r = 1; r <= 3; r++) {
      ctx.beginPath();
      ctx.arc(x, a.y, (h * r) / 3.2, Math.PI, 0);
      ctx.stroke();
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  ctx.fillStyle = pal.deco2;
  ctx.fillRect(a.x, b.y, b.x - a.x, Math.max(1, h * 0.08));
  ctx.strokeStyle = INK;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, a.y);
  ctx.stroke();
  ctx.globalAlpha = 1;
}
