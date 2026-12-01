/**
 * Caméra perspective placée derrière la ligne de fond du bas. Le cadrage s'adapte au
 * format de l'écran (portrait : plus haute et plongeante ; paysage : plus rasante).
 */
import { DOUBLES_HALF_W, HALF_L } from '../match/constants';

export interface Viewport {
  w: number;
  h: number;
  /** Marges réservées (HUD en haut, commandes tactiles en bas). */
  top: number;
  bottom: number;
}

export class Camera {
  cx = 0;
  cy = 0;
  focal = 1;
  private px = 0;
  private py = 0;
  private pz = 0;
  private cosP = 1;
  private sinP = 0;
  vp: Viewport = { w: 1, h: 1, top: 0, bottom: 0 };

  /** Position de l'œil le long du court (les décors ne doivent pas passer derrière). */
  get eyeY(): number { return this.py; }

  fit(vp: Viewport): void {
    this.vp = vp;
    const portrait = vp.h > vp.w * 1.05;
    this.py = portrait ? -HALF_L - 8.5 : -HALF_L - 12.5;
    this.pz = portrait ? 15 : 9.2;
    this.px = 0;
    const lookY = portrait ? 0.8 : 1.6;
    const pitch = Math.atan2(this.pz, lookY - this.py);
    this.cosP = Math.cos(pitch);
    this.sinP = Math.sin(pitch);
    const pts: [number, number, number][] = [
      [-DOUBLES_HALF_W - 1.4, -HALF_L - 2.2, 0],
      [DOUBLES_HALF_W + 1.4, -HALF_L - 2.2, 0],
      [-DOUBLES_HALF_W - 0.6, HALF_L + 2.2, 0],
      [DOUBLES_HALF_W + 0.6, HALF_L + 2.2, 0],
      [0, HALF_L + 2, 2.6],
    ];
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [x, y, z] of pts) {
      const n = this.norm(x, y, z);
      minX = Math.min(minX, n.x);
      maxX = Math.max(maxX, n.x);
      minY = Math.min(minY, n.y);
      maxY = Math.max(maxY, n.y);
    }
    const availH = vp.h - vp.top - vp.bottom;
    this.focal = Math.min((vp.w * 0.98) / (maxX - minX), (availH * 0.97) / (maxY - minY));
    this.cx = vp.w / 2 - (this.focal * (minX + maxX)) / 2;
    // Centrage vertical dans la zone disponible.
    const used = this.focal * (maxY - minY);
    const topY = vp.top + (availH - used) / 2;
    this.cy = topY + this.focal * maxY;
  }

  /** Coordonnées normalisées (avant focale) : x à droite, y vers le haut. */
  private norm(x: number, y: number, z: number): { x: number; y: number; d: number } {
    const dx = x - this.px;
    const dy = y - this.py;
    const dz = z - this.pz;
    const depth = dy * this.cosP - dz * this.sinP;
    const up = dy * this.sinP + dz * this.cosP;
    const d = Math.max(0.5, depth);
    return { x: dx / d, y: up / d, d };
  }

  /** Projection écran ; `s` = échelle en pixels par mètre à cette profondeur. */
  project(x: number, y: number, z: number): { x: number; y: number; s: number } {
    const n = this.norm(x, y, z);
    return { x: this.cx + this.focal * n.x, y: this.cy - this.focal * n.y, s: this.focal / n.d };
  }

  /** Inverse au sol (z = 0) : écran → monde, pour le placement tactile. */
  unproject(sx: number, sy: number): { x: number; y: number } {
    const nx = (sx - this.cx) / this.focal;
    const ny = (this.cy - sy) / this.focal;
    // Rayon : direction = right*nx + up*ny + forward ; intersecter z = 0.
    const fy = this.cosP;
    const fz = -this.sinP;
    const uy = this.sinP;
    const uz = this.cosP;
    const dirX = nx;
    const dirY = fy + uy * ny;
    const dirZ = fz + uz * ny;
    if (dirZ >= -1e-4) return { x: 0, y: HALF_L * 3 };
    const t = -this.pz / dirZ;
    return { x: this.px + dirX * t, y: this.py + dirY * t };
  }
}
