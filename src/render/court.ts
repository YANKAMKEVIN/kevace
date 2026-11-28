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
  const FAR = HALF_L + 6.5;
  // Aire extérieure.
  ctx.fillStyle = pal.outer;
  quad(ctx, cam, [
    [-30, -HALF_L - 14],
    [30, -HALF_L - 14],
    [30, FAR],
    [-30, FAR],
  ]);
  ctx.fill();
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
  // Bandeaux de fond (mur arrière) : bas du décor.
  drawBackWall(ctx, cam, v);
}

function drawBackWall(ctx: Ctx, cam: Camera, v: VenueDef): void {
  const FAR = HALF_L + 6.5;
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
