/** Effets visuels : poussière de rebond, éclats d'impact, traces de balle, confettis, textes flottants. */
import type { Camera } from './camera';
import { INK } from './theme';
import { eclats, onde, ONDE_S } from './impact';

type Ctx = CanvasRenderingContext2D;

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  size: number;
  color: string;
  grav: number;
}

interface FloatText {
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
  life: number;
}

interface Ring {
  x: number;
  y: number;
  z: number;
  t: number;
  force: number;
  color: string;
}

interface Mark {
  x: number;
  y: number;
  life: number;
}

/** Réserve de particules réutilisées : aucune allocation par image en jeu. */
export class Fx {
  private pool: Particle[] = [];
  private live: Particle[] = [];
  private texts: FloatText[] = [];
  marks: Mark[] = [];
  rings: Ring[] = [];
  flash = 0;
  shake = 0;
  maxParticles = 260;

  private spawn(): Particle | null {
    if (this.live.length >= this.maxParticles) return null;
    const p = this.pool.pop() ?? { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 1, color: '#fff', grav: 9 };
    this.live.push(p);
    return p;
  }

  burst(x: number, y: number, z: number, n: number, color: string, speed: number, size: number, life: number, grav = 9): void {
    for (let i = 0; i < n; i++) {
      const p = this.spawn();
      if (!p) return;
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.6);
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = Math.cos(a) * v;
      p.vy = Math.sin(a) * v;
      p.vz = Math.random() * speed;
      p.life = p.max = life * (0.6 + Math.random() * 0.4);
      p.size = size;
      p.color = color;
      p.grav = grav;
    }
  }

  dust(x: number, y: number, color: string): void {
    this.burst(x, y, 0.02, 9, color, 1.4, 0.07, 0.5, 3);
  }

  /** Impact de frappe : une onde au point de contact et des éclats, selon la force du coup (0 … 1). */
  impact(x: number, y: number, z: number, force: number, color: string, reduit = false): void {
    this.rings.push({ x, y, z, t: 0, force, color });
    if (this.rings.length > 6) this.rings.shift();
    if (!reduit) this.burst(x, y, z, eclats(force), color, 3 + force * 5, 0.08 + force * 0.07, 0.34, 2);
  }

  text(x: number, y: number, z: number, text: string, color: string): void {
    this.texts.push({ x, y, z, text, color, life: 1.1 });
  }

  mark(x: number, y: number): void {
    this.marks.push({ x, y, life: 6 });
    if (this.marks.length > 12) this.marks.shift();
  }

  confetti(cx: number, cy: number): void {
    const cols = ['#f2b632', '#e4572e', '#2a8c8c', '#f4ead2', '#f27ba6', '#7fd1b9'];
    for (let i = 0; i < 120; i++) {
      const p = this.spawn();
      if (!p) return;
      p.x = cx + (Math.random() - 0.5) * 12;
      p.y = cy + (Math.random() - 0.5) * 10;
      p.z = 6 + Math.random() * 4;
      p.vx = (Math.random() - 0.5) * 2;
      p.vy = (Math.random() - 0.5) * 2;
      p.vz = Math.random() * 2;
      p.life = p.max = 3 + Math.random() * 2;
      p.size = 0.09;
      p.color = cols[i % cols.length]!;
      p.grav = 1.2;
    }
  }

  update(dt: number): void {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const p = this.live[i]!;
      p.life -= dt;
      if (p.life <= 0) {
        this.live.splice(i, 1);
        this.pool.push(p);
        continue;
      }
      p.vz -= p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z = Math.max(0, p.z + p.vz * dt);
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i]!;
      t.life -= dt;
      t.z += dt * 0.8;
      if (t.life <= 0) this.texts.splice(i, 1);
    }
    for (const r of this.rings) r.t += dt;
    this.rings = this.rings.filter((r) => r.t < ONDE_S);
    for (const m of this.marks) m.life -= dt;
    this.marks = this.marks.filter((m) => m.life > 0);
    this.flash = Math.max(0, this.flash - dt * 3);
    this.shake = Math.max(0, this.shake - dt * 2.5);
  }

  drawMarks(ctx: Ctx, cam: Camera): void {
    for (const m of this.marks) {
      const p = cam.project(m.x, m.y, 0);
      ctx.fillStyle = `rgba(90,40,20,${Math.min(0.35, m.life * 0.1)})`;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.s * 0.09, p.s * 0.045, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  draw(ctx: Ctx, cam: Camera): void {
    for (const r of this.rings) {
      const q = cam.project(r.x, r.y, r.z);
      const o = onde(r.t);
      const rad = Math.max(16 + 18 * r.force, q.s * (0.5 + 1.1 * r.force)) * o.r;
      const lw = Math.max(3, q.s * 0.08 * r.force + 2) * (0.4 + 0.6 * o.a);
      ctx.globalAlpha = o.a * 0.55;
      ctx.strokeStyle = INK;
      ctx.lineWidth = lw + 3;
      ctx.beginPath();
      ctx.arc(q.x, q.y, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = o.a;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(q.x, q.y, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = o.a * 0.5;
      ctx.fillStyle = '#fffbe8';
      ctx.beginPath();
      ctx.arc(q.x, q.y, Math.max(3, (10 + 14 * r.force) * (1 - o.r)), 0, Math.PI * 2);
      ctx.fill();
    }
    for (const p of this.live) {
      const q = cam.project(p.x, p.y, p.z);
      ctx.globalAlpha = Math.min(1, (p.life / p.max) * 1.5);
      ctx.fillStyle = p.color;
      const r = Math.max(1, p.size * q.s);
      ctx.fillRect(q.x - r / 2, q.y - r / 2, r, r);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    for (const t of this.texts) {
      const q = cam.project(t.x, t.y, t.z);
      const size = Math.max(14, q.s * 0.55);
      ctx.globalAlpha = Math.min(1, t.life * 2);
      ctx.font = `800 ${size}px Fraunces, Georgia, serif`;
      ctx.lineWidth = size * 0.16;
      ctx.strokeStyle = INK;
      ctx.strokeText(t.text, q.x, q.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, q.x, q.y);
    }
    ctx.globalAlpha = 1;
  }

  get count(): number {
    return this.live.length;
  }
}
