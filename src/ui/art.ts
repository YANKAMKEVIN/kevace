/** Illustrations peintes (générées hors ligne, converties en WebP). Absentes : rendu vectoriel de repli. */
const files = import.meta.glob('../assets/art/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const byId: Record<string, string> = {};
for (const [path, url] of Object.entries(files)) {
  const id = path.split('/').pop()!.replace('.webp', '');
  byId[id] = url;
}

export const ART_IDS = Object.keys(byId);

export function artUrl(id: string): string | null {
  return byId[id] ?? null;
}

const cache = new Map<string, HTMLImageElement>();
/** Image préchargée (ou null si l'illustration n'existe pas). */
export function artImage(id: string): HTMLImageElement | null {
  const url = artUrl(id);
  if (!url) return null;
  let img = cache.get(id);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = url;
    cache.set(id, img);
  }
  return img;
}
