/**
 * Mouvement signature : au repos, le petit tableau de l'accueil joue un jeu tout seul.
 * Toutes les 2,2 s une plaque bascule (15, 30, 40, Jeu…), puis le jeu recommence.
 * Sous prefers-reduced-motion, rien ne tourne : le tableau reste figé sur « 40 – 30 ».
 */
import { tournerPlaque } from './volet';

/** Un jeu de démonstration, point par point : [serveur, relanceur]. */
export const ECHANGE: readonly (readonly [string, string])[] = [
  ['0', '0'],
  ['15', '0'],
  ['30', '0'],
  ['30', '15'],
  ['40', '15'],
  ['40', '30'],
  ['Jeu', '30'],
];
/** L'état affiché quand le mouvement est coupé (balle de jeu). */
export const ECHANGE_FIGE: readonly [string, string] = ['40', '30'];
export const PERIODE_MS = 2200;

/** L'étape suivante du jeu de démonstration (il boucle). */
export function etapeSuivante(i: number): number {
  return (i + 1) % ECHANGE.length;
}

/** Combien de plaques basculent en passant de l'étape i à la suivante (toujours 1 ou 2). */
export function plaquesQuiTournent(i: number): number {
  const a = ECHANGE[i]!;
  const b = ECHANGE[etapeSuivante(i)]!;
  return (a[0] !== b[0] ? 1 : 0) + (a[1] !== b[1] ? 1 : 0);
}

export function mouvementReduit(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Anime les deux plaques de `hote` (éléments `.plaque`). Rend la fonction d'arrêt.
 * La boucle s'arrête d'elle-même quand le tableau quitte la page.
 */
export function lancerEchange(hote: HTMLElement, reduit = mouvementReduit()): () => void {
  const plaques = [...hote.querySelectorAll<HTMLElement>('.plaque')];
  const poser = (etat: readonly [string, string]): void => plaques.forEach((p, k) => tournerPlaque(p, etat[k as 0 | 1] ?? ''));
  hote.dataset.mouvement = reduit ? 'fige' : 'actif';
  if (reduit || plaques.length < 2) {
    plaques.forEach((p, k) => (p.textContent = ECHANGE_FIGE[k as 0 | 1] ?? ''));
    return () => undefined;
  }
  let i = 0;
  const id = setInterval(() => {
    if (!hote.isConnected) return clearInterval(id);
    i = etapeSuivante(i);
    poser(ECHANGE[i]!);
  }, PERIODE_MS);
  return () => clearInterval(id);
}
