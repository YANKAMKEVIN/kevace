/** Portrait d'un joueur : illustration peinte si disponible, sinon buste vectoriel rendu sur canevas. */
import type { PlayerDef } from '../data/players';
import { newPlayer } from '../match/player';
import { drawPlayer } from '../render/sprites';
import { Camera } from '../render/camera';
import { artUrl } from './art';
import { shade } from '../render/theme';

const cache = new Map<string, string>();

/** URL d'image (data URL mise en cache) du portrait vectoriel. */
export function vectorPortrait(def: PlayerDef, size = 220, pose: 'face' | 'joie' = 'face'): string {
  const key = `${def.id}:${size}:${pose}:${def.colors.shirt}`;
  const hit = cache.get(key);
  if (hit) return hit;
  if (typeof document === 'undefined') return '';
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  // Fond : soleil Art déco dans la couleur du joueur.
  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, shade(def.colors.shirt, 0.55));
  g.addColorStop(1, shade(def.colors.shirt, 0.15));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = '#fff8e6';
  for (let i = 0; i < 12; i++) {
    const a = Math.PI + (i / 12) * Math.PI;
    ctx.beginPath();
    ctx.moveTo(size / 2, size * 0.95);
    ctx.arc(size / 2, size * 0.95, size * 1.2, a, a + Math.PI / 24);
    ctx.fill();
  }
  ctx.restore();
  // Caméra fictive : on dessine le joueur vu de face, grand format.
  const cam = new Camera();
  (cam as unknown as { project: (x: number, y: number, z: number) => { x: number; y: number; s: number } }).project = (x, _y, z) => ({
    x: size / 2 + x * size * 0.5,
    y: size * 1.32 - z * size * 0.5,
    s: size * 0.62,
  });
  const p = newPlayer(1, def, def.stats, 1, false);
  p.x = 0;
  p.y = 0;
  if (pose === 'joie') {
    p.mood = 'joie';
    p.moodT = 1;
  }
  drawPlayer(ctx, cam, p, { serving: null, tossZ: 0, time: 0.4 });
  const url = c.toDataURL('image/png');
  cache.set(key, url);
  return url;
}

export function portraitUrl(def: PlayerDef, size = 220): string {
  return artUrl(`joueur_${def.id}`) ?? vectorPortrait(def, size);
}
