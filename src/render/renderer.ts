/**
 * Rendu d'une image de match : décor et court pré-rendus, puis tri en profondeur
 * des joueurs, du filet et de la balle. Densité de pixels plafonnée pour le mobile.
 */
import { DOUBLES_HALF_W, HALF_L, NET_H } from '../match/constants';
import type { MatchEngine } from '../match/engine';
import type { VenueDef } from '../data/venues';
import { Camera, type Viewport } from './camera';
import { drawGround } from './court';
import { drawBackdrop, standBands } from './backdrop';
import { Director, crowdLift } from './director';
import { drawPlayer, drawShadow } from './sprites';
import { Fx } from './fx';
import { Reading } from './reading';
import { BALL, BALL_DARK, INK, SPECIAL_COLORS } from './theme';

type Ctx = CanvasRenderingContext2D;

export class Renderer {
  readonly cam = new Camera();
  readonly fx = new Fx();
  readonly director = new Director();
  /** Aides de lecture : point de rebond, zone de frappe, charge (1.5). */
  readonly reading = new Reading();
  private bands: { top: number; bottom: number }[] = [];
  private ctx: Ctx;
  private bg: HTMLCanvasElement;
  private dpr = 1;
  private trail: { x: number; y: number; z: number }[] = [];
  private venue: VenueDef | null = null;
  private art: HTMLImageElement | null = null;
  quality: 'basse' | 'haute' = 'haute';
  /** Cible d'entraînement au sol. */
  target: { x: number; y: number; r: number } | null = null;
  time = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.bg = document.createElement('canvas');
  }

  setVenue(v: VenueDef, art: HTMLImageElement | null): void {
    this.venue = v;
    this.art = art;
    this.trail = [];
    this.fx.marks = [];
    this.prerender();
    // L'illustration se charge en asynchrone : on refait le décor dès qu'elle est prête.
    if (art && !(art.complete && art.naturalWidth > 0)) {
      art.addEventListener('load', () => { if (this.art === art) this.prerender(); }, { once: true });
    }
  }

  resize(vp: Viewport, quality: 'basse' | 'haute'): void {
    this.quality = quality;
    const maxDpr = quality === 'basse' ? 1 : 2;
    this.dpr = Math.min(maxDpr, globalThis.devicePixelRatio || 1);
    this.canvas.width = Math.round(vp.w * this.dpr);
    this.canvas.height = Math.round(vp.h * this.dpr);
    this.canvas.style.width = `${vp.w}px`;
    this.canvas.style.height = `${vp.h}px`;
    this.cam.fit(vp);
    this.fx.maxParticles = quality === 'basse' ? 90 : 260;
    this.prerender();
  }

  private prerender(): void {
    if (!this.venue || this.cam.vp.w < 50 || this.cam.vp.h < 50) return;
    const vp = this.cam.vp;
    this.bg.width = Math.round(vp.w * this.dpr);
    this.bg.height = Math.round(vp.h * this.dpr);
    const g = this.bg.getContext('2d')!;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    drawBackdrop(g, this.cam, this.venue, this.art);
    drawGround(g, this.cam, this.venue);
    this.bands = standBands(this.cam);
  }

  draw(eng: MatchEngine, dt: number): void {
    this.time += dt;
    this.fx.update(dt);
    const ctx = this.ctx;
    const cam = this.cam;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    let ox = 0;
    let oy = 0;
    if (this.fx.shake > 0) {
      ox = (Math.random() - 0.5) * this.fx.shake * 10;
      oy = (Math.random() - 0.5) * this.fx.shake * 10;
    }
    // Cadre de la réalisation : zoom et glissement appliqués à toute l'image.
    const view = this.director.view(cam.vp.w, cam.vp.h);
    ctx.translate(cam.vp.w / 2 + view.ox + ox, cam.vp.h / 2 + view.oy + oy);
    ctx.scale(view.zoom, view.zoom);
    ctx.translate(-cam.vp.w / 2, -cam.vp.h / 2);
    ctx.drawImage(this.bg, 0, 0, cam.vp.w, cam.vp.h);
    this.drawCheer(ctx);
    this.fx.drawMarks(ctx, cam);
    if (this.target) this.drawTarget(ctx);
    this.reading.draw(ctx, cam, eng, this.time);
    const b = eng.ball;
    // Trace de balle.
    if (b.live && eng.phase !== 'serve') {
      this.trail.push({ x: b.x, y: b.y, z: b.z });
      if (this.trail.length > (b.special ? 14 : 7)) this.trail.shift();
    } else this.trail = [];

    // Tri en profondeur : plus loin d'abord.
    type Item = { y: number; draw: () => void };
    const items: Item[] = [];
    for (const p of eng.players) {
      const serving = eng.score.server === p.side && (eng.phase === 'serve' || eng.phase === 'toss') ? (eng.phase === 'toss' ? 'toss' : 'idle') : null;
      items.push({ y: p.y, draw: () => drawPlayer(ctx, cam, p, { serving, tossZ: b.z, time: this.time }) });
    }
    items.push({ y: 0, draw: () => this.drawNet(ctx) });
    if (b.live) {
      items.push({ y: b.y + 0.01, draw: () => this.drawBall(ctx, eng) });
    }
    items.sort((a, c) => c.y - a.y);
    // Ombre de la balle sous tout le reste.
    if (b.live) drawShadow(ctx, cam, b.x, b.y, 0.06 + Math.min(0.08, b.z * 0.01), Math.max(0.08, 0.35 - b.z * 0.04));
    for (const it of items) it.draw();
    this.fx.draw(ctx, cam);
    // Voiles plein écran : hors du cadre de la réalisation.
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.fx.flash > 0) {
      ctx.fillStyle = `rgba(255,243,200,${this.fx.flash * 0.35})`;
      ctx.fillRect(-20, -20, cam.vp.w + 40, cam.vp.h + 40);
    }
    // Vignette chaude (style affiche).
    if (this.quality === 'haute') {
      const v = ctx.createRadialGradient(cam.vp.w / 2, cam.vp.h / 2, Math.min(cam.vp.w, cam.vp.h) * 0.4, cam.vp.w / 2, cam.vp.h / 2, Math.max(cam.vp.w, cam.vp.h) * 0.75);
      v.addColorStop(0, 'rgba(42,29,23,0)');
      v.addColorStop(1, 'rgba(42,29,23,0.28)');
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, cam.vp.w, cam.vp.h);
    }
  }

  /** Le public se lève : chaque bloc de tribune saute en ola, et des flashs crépitent sur les grands points. */
  private drawCheer(ctx: Ctx): void {
    const cheer = this.director.cheer;
    if (cheer < 0.03) return;
    const { w, h } = this.cam.vp;
    const cols = this.quality === 'basse' ? 14 : 28;
    const cw = w / cols;
    this.bands.forEach((band, r) => {
      const bh = band.bottom - band.top;
      if (band.top < 0 || band.bottom > h || bh < 2) return;
      for (let i = 0; i < cols; i++) {
        const lift = crowdLift(cheer, i, r, this.time) * bh * 0.34;
        if (lift < 0.5) continue;
        ctx.drawImage(this.bg, i * cw * this.dpr, band.top * this.dpr, cw * this.dpr, bh * this.dpr, i * cw, band.top - lift, cw, bh);
      }
    });
    if (cheer > 0.6 && this.bands.length) {
      const top = this.bands[this.bands.length - 1]!.top;
      const bottom = this.bands[0]!.bottom;
      ctx.fillStyle = '#ffffff';
      for (let k = 0; k < 3; k++) {
        const x = Math.random() * w;
        const y = top + Math.random() * (bottom - top);
        const r = 1.5 + Math.random() * 3;
        ctx.globalAlpha = 0.9;
        ctx.fillRect(x - r, y - 0.6, r * 2, 1.2);
        ctx.fillRect(x - 0.6, y - r, 1.2, r * 2);
      }
      ctx.globalAlpha = 1;
    }
  }

  private drawNet(ctx: Ctx): void {
    const cam = this.cam;
    const W = DOUBLES_HALF_W + 0.9;
    const l0 = cam.project(-W, 0, 0);
    const r0 = cam.project(W, 0, 0);
    const l1 = cam.project(-W, 0, NET_H + 0.12);
    const r1 = cam.project(W, 0, NET_H + 0.12);
    const c1 = cam.project(0, 0, NET_H);
    // Filet maillé.
    ctx.fillStyle = 'rgba(30,22,18,0.38)';
    ctx.beginPath();
    ctx.moveTo(l0.x, l0.y);
    ctx.lineTo(l1.x, l1.y);
    ctx.quadraticCurveTo(c1.x, c1.y + (l1.y - c1.y) * -0.2, r1.x, r1.y);
    ctx.lineTo(r0.x, r0.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    const n = 40;
    for (let i = 1; i < n; i++) {
      const x = -W + (2 * W * i) / n;
      const a = cam.project(x, 0, 0);
      const t = cam.project(x, 0, NET_H + 0.12 * Math.abs(x / W));
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(t.x, t.y);
      ctx.stroke();
    }
    for (let k = 1; k < 6; k++) {
      const z = (NET_H * k) / 6;
      const a = cam.project(-W, 0, z);
      const b = cam.project(W, 0, z);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    // Bande blanche.
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(2, c1.s * 0.09);
    ctx.beginPath();
    ctx.moveTo(l1.x, l1.y);
    ctx.quadraticCurveTo(c1.x, c1.y + (l1.y - c1.y) * -0.2, r1.x, r1.y);
    ctx.stroke();
    ctx.strokeStyle = '#fbf7ee';
    ctx.lineWidth = Math.max(1.5, c1.s * 0.06);
    ctx.stroke();
    // Poteaux.
    for (const p of [
      [l0, l1],
      [r0, r1],
    ] as const) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(3, p[0].s * 0.12);
      ctx.beginPath();
      ctx.moveTo(p[0].x, p[0].y);
      ctx.lineTo(p[1].x, p[1].y - 2);
      ctx.stroke();
      ctx.strokeStyle = '#d9cbb0';
      ctx.lineWidth = Math.max(2, p[0].s * 0.08);
      ctx.stroke();
    }
    void HALF_L;
  }

  private drawBall(ctx: Ctx, eng: MatchEngine): void {
    const cam = this.cam;
    const b = eng.ball;
    const spec = b.special && b.hitter !== -1 ? SPECIAL_COLORS[eng.players[b.hitter].def.special] ?? '#ffe066' : null;
    // Trace.
    if (this.trail.length > 1) {
      ctx.lineCap = 'round';
      for (let i = 1; i < this.trail.length; i++) {
        const a = this.trail[i - 1]!;
        const c = this.trail[i]!;
        const pa = cam.project(a.x, a.y, a.z);
        const pc = cam.project(c.x, c.y, c.z);
        ctx.strokeStyle = spec ?? 'rgba(255,255,230,1)';
        ctx.globalAlpha = (i / this.trail.length) * (spec ? 0.8 : 0.35);
        ctx.lineWidth = Math.max(1, pc.s * (spec ? 0.12 : 0.06) * (i / this.trail.length));
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pc.x, pc.y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    const p = cam.project(b.x, b.y, b.z);
    const r = Math.max(2.5, p.s * 0.09);
    if (spec) {
      const g = ctx.createRadialGradient(p.x, p.y, r * 0.5, p.x, p.y, r * 4);
      g.addColorStop(0, spec + 'cc');
      g.addColorStop(1, spec + '00');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = BALL;
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1, r * 0.25);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = BALL_DARK;
    ctx.lineWidth = Math.max(0.6, r * 0.18);
    ctx.beginPath();
    ctx.arc(p.x - r * 0.9, p.y, r * 0.8, -0.9, 0.9);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.arc(p.x - r * 0.3, p.y - r * 0.35, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawTarget(ctx: Ctx): void {
    const t = this.target!;
    const pulse = 1 + Math.sin(this.time * 5) * 0.06;
    for (let k = 3; k >= 1; k--) {
      ctx.fillStyle = k % 2 ? 'rgba(242,182,50,0.55)' : 'rgba(244,234,210,0.7)';
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const p = this.cam.project(t.x + Math.cos(a) * t.r * pulse * (k / 3), t.y + Math.sin(a) * t.r * pulse * (k / 3), 0);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.fill();
    }
  }

  /** Marqueur de visée / point de chute prévu (aide à l'entraînement). */
  projectPoint(x: number, y: number, z = 0): { x: number; y: number; s: number } {
    return this.cam.project(x, y, z);
  }
}
