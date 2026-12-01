/**
 * Décor peint de chaque court : ciel, paysage stylisé façon affiche, tribunes et public.
 * Pré-rendu une fois par redimensionnement ; une illustration peinte peut remplacer le paysage.
 */
import { HALF_L } from '../match/constants';
import type { VenueDef } from '../data/venues';
import type { Camera } from './camera';
import { INK, mix, shade } from './theme';
import { Rng } from '../core/rng';
import { spectator } from './court';

type Ctx = CanvasRenderingContext2D;
const FAR = HALF_L + 6.5;
const STAND_ROWS = 5;

/** Part haute de l'affiche utilisée comme décor (ciel + paysage). */
const SKY_CROP = 0.5;

export function drawBackdrop(ctx: Ctx, cam: Camera, v: VenueDef, art: HTMLImageElement | null): void {
  const W = cam.vp.w;
  const wallTop = cam.project(0, FAR, 1.1).y;
  const standTop = cam.project(0, FAR + STAND_ROWS, 1.1 + STAND_ROWS * 0.7).y;
  const pal = v.pal;
  // Ciel.
  const g = ctx.createLinearGradient(0, 0, 0, standTop);
  g.addColorStop(0, pal.skyTop);
  g.addColorStop(1, pal.skyLow);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, wallTop + 2);
  if (art && art.complete && art.naturalWidth > 0) {
    // Illustration peinte : on ne garde que le haut (ciel + décor lointain), recadré « cover »
    // et ancré juste au-dessus des tribunes ; le court peint du bas de l'affiche est écarté.
    const area = standTop + (wallTop - standTop) * 0.35;
    const srcH = art.naturalHeight * SKY_CROP;
    const scale = Math.max(W / art.naturalWidth, area / srcH);
    const dw = art.naturalWidth * scale;
    const dh = srcH * scale;
    ctx.drawImage(art, 0, 0, art.naturalWidth, srcH, (W - dw) / 2, area - dh, dw, dh);
  } else {
    sceneFor(ctx, v, W, standTop);
  }
  drawStands(ctx, cam, v);
  // Voile atmosphérique sous la ligne d'horizon.
  const haze = ctx.createLinearGradient(0, standTop - 30, 0, standTop + 10);
  haze.addColorStop(0, 'rgba(255,255,255,0)');
  haze.addColorStop(1, mix(pal.skyLow, '#ffffff', 0.3) + '33');
  ctx.fillStyle = haze;
  ctx.fillRect(0, standTop - 30, W, 40);
  void INK;
}

/** Bandes d'écran occupées par chaque rang des tribunes du fond (du plus bas au plus haut). */
export function standBands(cam: Camera): { top: number; bottom: number }[] {
  const out: { top: number; bottom: number }[] = [];
  for (let r = 0; r < STAND_ROWS; r++) {
    const a = cam.project(0, FAR + r, 1.1 + r * 0.7);
    const b = cam.project(0, FAR + r + 1, 1.1 + (r + 1) * 0.7);
    out.push({ top: b.y, bottom: a.y });
  }
  return out;
}

function drawStands(ctx: Ctx, cam: Camera, v: VenueDef): void {
  const pal = v.pal;
  const rows = STAND_ROWS;
  const rng = new Rng(v.id.length * 97 + 13);
  for (let r = rows - 1; r >= 0; r--) {
    const y0 = FAR + r * 1.0;
    const z0 = 1.1 + r * 0.7;
    const a = cam.project(-40, y0, z0);
    const b = cam.project(40, y0 + 1, z0 + 0.7);
    // Gradin.
    ctx.fillStyle = shade(pal.crowd, r % 2 === 0 ? -0.05 : 0.05);
    ctx.fillRect(0, b.y, cam.vp.w, a.y - b.y + 1);
    // Ombre du rang au-dessus : les gradins prennent du relief.
    const rs = ctx.createLinearGradient(0, b.y, 0, a.y);
    rs.addColorStop(0, 'rgba(20,10,6,0.28)');
    rs.addColorStop(0.5, 'rgba(20,10,6,0)');
    ctx.fillStyle = rs;
    ctx.fillRect(0, b.y, cam.vp.w, a.y - b.y + 1);
    // Spectateurs.
    const s = cam.project(0, y0 + 0.5, z0).s;
    const n = Math.min(160, Math.floor(cam.vp.w / Math.max(3, s * 0.55)));
    for (let i = 0; i < n; i++) {
      if (rng.chance(0.08)) continue;
      const x = (i + rng.range(-0.3, 0.3)) * (cam.vp.w / n);
      const yy = b.y + (a.y - b.y) * 0.35 + rng.range(-1, 1);
      spectator(ctx, x, yy, Math.max(1.2, s * 0.19), rng);
    }
  }
}

function sceneFor(ctx: Ctx, v: VenueDef, W: number, base: number): void {
  const rng = new Rng(v.id.length * 31 + 5);
  const p = v.pal;
  const H = Math.max(60, base);
  const sun = (x: number, y: number, r: number, col: string, rays: boolean): void => {
    if (rays) {
      ctx.save();
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = col;
      for (let i = 0; i < 14; i++) {
        const a0 = Math.PI + (i / 14) * Math.PI;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.arc(x, y, Math.max(W, H) * 1.2, a0, a0 + Math.PI / 28);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  switch (v.sky) {
    case 'jour':
    case 'or':
    case 'couchant':
      sun(W * 0.72, H * (v.sky === 'jour' ? 0.35 : 0.72), H * 0.16, v.sky === 'jour' ? '#fff3cf' : '#ffd27a', true);
      break;
    case 'nuit':
      for (let i = 0; i < 90; i++) {
        ctx.fillStyle = `rgba(255,255,255,${rng.range(0.3, 0.9)})`;
        ctx.fillRect(rng.range(0, W), rng.range(0, H * 0.7), 1.5, 1.5);
      }
      sun(W * 0.2, H * 0.25, H * 0.07, '#fdf2d0', false);
      break;
    case 'matin':
      sun(W * 0.25, H * 0.3, H * 0.12, '#fffbe6', false);
      break;
    case 'interieur':
      break;
  }
  switch (v.id) {
    case 'port-soleil':
      hills(ctx, W, base - H * 0.22, H * 0.18, shade(p.deco2, -0.25), rng);
      houses(ctx, W, base - H * 0.18, H * 0.16, ['#e9b872', '#d98e5a', '#f4ead2', '#c8643b'], rng);
      ctx.fillStyle = p.deco1;
      ctx.fillRect(0, base - H * 0.08, W, H * 0.08);
      boats(ctx, W, base - H * 0.08, H * 0.12, rng);
      break;
    case 'verdelys':
      hills(ctx, W, base - H * 0.25, H * 0.2, shade(p.deco1, 0.2), rng);
      trees(ctx, W, base - H * 0.05, H * 0.25, p.deco1, rng);
      pavilion(ctx, W * 0.3, base - H * 0.05, H * 0.28, p.deco2);
      break;
    case 'azur':
      ctx.fillStyle = shade(p.deco1, 0.1);
      ctx.fillRect(0, base - H * 0.16, W, H * 0.16);
      arena(ctx, W, base - H * 0.04, H * 0.3, p.deco2);
      palms(ctx, W, base, H * 0.42, '#1f5e4a', rng);
      break;
    case 'ambre':
      dunes(ctx, W, base, H * 0.35, [shade(p.deco2, -0.1), shade(p.deco1, 0.1), shade(p.deco2, -0.3)], rng);
      palms(ctx, W, base, H * 0.36, shade(p.deco1, -0.4), rng);
      break;
    case 'boreal':
      aurora(ctx, W, H, [p.deco1, p.deco2]);
      dome(ctx, W, H, shade(p.skyTop, 0.12));
      break;
    case 'lumen':
      skyline(ctx, W, base, H * 0.55, shade(p.skyTop, 0.12), [p.deco1, p.deco2, '#ffe9a8'], rng);
      break;
    case 'couronne':
      hills(ctx, W, base - H * 0.2, H * 0.14, shade(p.deco1, -0.2), rng);
      colonnade(ctx, W, base, H * 0.42, p.deco2, p.deco1, rng);
      break;
  }
}

function hills(ctx: Ctx, W: number, y: number, h: number, col: string, rng: Rng): void {
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(0, y + h);
  for (let x = 0; x <= W + 40; x += 40) ctx.quadraticCurveTo(x + 20, y + rng.range(-h * 0.5, h * 0.3), x + 40, y + rng.range(0, h * 0.4));
  ctx.lineTo(W, y + h * 2);
  ctx.lineTo(0, y + h * 2);
  ctx.fill();
}

function houses(ctx: Ctx, W: number, y: number, h: number, cols: string[], rng: Rng): void {
  let x = -10;
  while (x < W) {
    const w = rng.range(h * 0.5, h * 1.1);
    const hh = rng.range(h * 0.5, h);
    ctx.fillStyle = rng.pick(cols);
    ctx.fillRect(x, y + h - hh, w, hh + h);
    ctx.fillStyle = '#b4472c';
    ctx.beginPath();
    ctx.moveTo(x - 2, y + h - hh);
    ctx.lineTo(x + w / 2, y + h - hh - h * 0.18);
    ctx.lineTo(x + w + 2, y + h - hh);
    ctx.fill();
    ctx.fillStyle = 'rgba(42,29,23,0.45)';
    for (let i = 0; i < 2; i++) ctx.fillRect(x + w * (0.2 + i * 0.4), y + h - hh * 0.7, w * 0.18, hh * 0.22);
    x += w + rng.range(0, 4);
  }
}

function boats(ctx: Ctx, W: number, y: number, h: number, rng: Rng): void {
  for (let i = 0; i < 6; i++) {
    const x = rng.range(0, W);
    const s = rng.range(0.5, 1) * h;
    ctx.fillStyle = '#f4ead2';
    ctx.beginPath();
    ctx.moveTo(x, y - s * 0.15);
    ctx.lineTo(x, y - s);
    ctx.lineTo(x + s * 0.5, y - s * 0.15);
    ctx.fill();
    ctx.fillStyle = '#7a3b2a';
    ctx.fillRect(x - s * 0.3, y - s * 0.15, s * 0.9, s * 0.12);
  }
}

function trees(ctx: Ctx, W: number, y: number, h: number, col: string, rng: Rng): void {
  for (let i = 0; i < Math.ceil(W / (h * 0.5)); i++) {
    const x = i * h * 0.5 + rng.range(-8, 8);
    const r = rng.range(0.25, 0.4) * h;
    ctx.fillStyle = shade(col, rng.range(-0.15, 0.1));
    ctx.beginPath();
    ctx.ellipse(x, y - r, r * 0.8, r, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = shade(col, -0.25);
  ctx.fillRect(0, y - h * 0.12, W, h * 0.12);
}

function pavilion(ctx: Ctx, x: number, y: number, h: number, col: string): void {
  ctx.fillStyle = col;
  ctx.fillRect(x - h * 0.6, y - h * 0.55, h * 1.2, h * 0.55);
  ctx.fillStyle = shade(col, -0.35);
  ctx.beginPath();
  ctx.moveTo(x - h * 0.75, y - h * 0.55);
  ctx.lineTo(x, y - h);
  ctx.lineTo(x + h * 0.75, y - h * 0.55);
  ctx.fill();
  ctx.fillStyle = 'rgba(42,29,23,0.35)';
  for (let i = 0; i < 4; i++) ctx.fillRect(x - h * 0.5 + i * h * 0.3, y - h * 0.45, h * 0.12, h * 0.4);
}

function arena(ctx: Ctx, W: number, y: number, h: number, col: string): void {
  ctx.strokeStyle = col;
  ctx.lineWidth = Math.max(2, h * 0.05);
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(W / 2, y, W * (0.55 - i * 0.05), h * (1 - i * 0.12), 0, Math.PI, 0);
    ctx.stroke();
  }
}

function palms(ctx: Ctx, W: number, base: number, h: number, col: string, rng: Rng): void {
  for (let i = 0; i < 5; i++) {
    const x = rng.chance(0.5) ? rng.range(0, W * 0.25) : rng.range(W * 0.75, W);
    const hh = rng.range(0.7, 1) * h;
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(2, h * 0.04);
    ctx.beginPath();
    ctx.moveTo(x, base);
    ctx.quadraticCurveTo(x + hh * 0.15, base - hh * 0.5, x + hh * 0.05, base - hh);
    ctx.stroke();
    ctx.fillStyle = col;
    for (let k = 0; k < 6; k++) {
      const a = -Math.PI / 2 + (k - 2.5) * 0.55;
      ctx.beginPath();
      ctx.ellipse(x + hh * 0.05 + Math.cos(a) * hh * 0.18, base - hh + Math.sin(a) * hh * 0.1 + hh * 0.06, hh * 0.2, hh * 0.05, a, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function dunes(ctx: Ctx, W: number, base: number, h: number, cols: string[], rng: Rng): void {
  cols.forEach((c, i) => {
    const y = base - h * (1 - i * 0.3);
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(0, base);
    let x = 0;
    ctx.lineTo(0, y + rng.range(0, h * 0.2));
    while (x < W) {
      const w = rng.range(W * 0.2, W * 0.4);
      ctx.quadraticCurveTo(x + w / 2, y - h * rng.range(0.1, 0.35), x + w, y + rng.range(0, h * 0.2));
      x += w;
    }
    ctx.lineTo(W, base);
    ctx.fill();
  });
}

function aurora(ctx: Ctx, W: number, H: number, cols: string[]): void {
  cols.forEach((c, i) => {
    const g = ctx.createLinearGradient(0, H * 0.1, 0, H * 0.6);
    g.addColorStop(0, c + '00');
    g.addColorStop(0.5, c + '88');
    g.addColorStop(1, c + '00');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, H * (0.3 + i * 0.1));
    for (let x = 0; x <= W; x += W / 6) ctx.quadraticCurveTo(x + W / 12, H * (0.15 + i * 0.12 + ((x / W) % 0.2)), x + W / 6, H * (0.32 + i * 0.08));
    ctx.lineTo(W, H * 0.62);
    ctx.lineTo(0, H * 0.62);
    ctx.fill();
  });
}

function dome(ctx: Ctx, W: number, H: number, col: string): void {
  ctx.strokeStyle = col;
  ctx.lineWidth = 3;
  for (let i = -6; i <= 6; i++) {
    ctx.beginPath();
    ctx.moveTo(W / 2 + i * W * 0.02, -10);
    ctx.quadraticCurveTo(W / 2 + i * W * 0.12, H * 0.3, W / 2 + i * W * 0.2, H);
    ctx.stroke();
  }
  for (let k = 1; k < 4; k++) {
    ctx.beginPath();
    ctx.ellipse(W / 2, -H * 0.1, W * 0.2 * k, H * 0.28 * k, 0, 0, Math.PI);
    ctx.stroke();
  }
}

function skyline(ctx: Ctx, W: number, base: number, h: number, col: string, lights: string[], rng: Rng): void {
  let x = -5;
  while (x < W) {
    const w = rng.range(h * 0.15, h * 0.35);
    const hh = rng.range(0.3, 1) * h;
    ctx.fillStyle = shade(col, rng.range(-0.1, 0.08));
    ctx.fillRect(x, base - hh, w, hh);
    for (let yy = base - hh + 6; yy < base - 4; yy += 7) {
      for (let xx = x + 3; xx < x + w - 3; xx += 6) {
        if (!rng.chance(0.35)) continue;
        ctx.fillStyle = rng.pick(lights);
        ctx.globalAlpha = rng.range(0.4, 0.95);
        ctx.fillRect(xx, yy, 2.5, 3);
      }
    }
    ctx.globalAlpha = 1;
    x += w + 2;
  }
}

function colonnade(ctx: Ctx, W: number, base: number, h: number, col: string, gold: string, rng: Rng): void {
  ctx.fillStyle = shade(col, -0.05);
  ctx.fillRect(0, base - h * 0.75, W, h * 0.75);
  const n = Math.ceil(W / (h * 0.28));
  for (let i = 0; i < n; i++) {
    const x = i * h * 0.28;
    ctx.fillStyle = shade(col, -0.25);
    ctx.fillRect(x + h * 0.08, base - h * 0.62, h * 0.12, h * 0.62);
  }
  ctx.fillStyle = gold;
  ctx.fillRect(0, base - h * 0.8, W, h * 0.08);
  for (let i = 0; i < 9; i++) {
    const x = (i + 0.5) * (W / 9);
    ctx.strokeStyle = shade(col, -0.4);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, base - h * 0.8);
    ctx.lineTo(x, base - h * 1.1);
    ctx.stroke();
    ctx.fillStyle = rng.pick(['#e4572e', '#f2b632', '#2a8c8c', '#f4ead2']);
    ctx.beginPath();
    ctx.moveTo(x, base - h * 1.1);
    ctx.lineTo(x + h * 0.14, base - h * 1.05);
    ctx.lineTo(x, base - h * 1.0);
    ctx.fill();
  }
}
