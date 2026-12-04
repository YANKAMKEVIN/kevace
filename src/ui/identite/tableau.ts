/**
 * Tableau de score du match : deux lignes de bois peint, le nom au pochoir, puis une plaque
 * par chiffre (sets joués, jeux, points). Seules les plaques dont la valeur a changé basculent.
 * Module pur : il rend du HTML à partir d'un état simple.
 */
import { esc } from '../dom';
import { plaque } from './volet';

export interface LigneTableau {
  nom: string;
  couleur: string;
  service: boolean;
  /** Jeux gagnés dans chaque set terminé, et si ce set a été gagné. */
  sets: { jeux: number; gagne: boolean }[];
  jeux: number;
  /** Libellé du point (« 15 », « AV »…), vide une fois le match fini. */
  points: string;
}

/** Les valeurs affichées d'une ligne, dans l'ordre des plaques. */
export function valeurs(l: LigneTableau): string[] {
  return [...l.sets.map((s) => String(s.jeux)), String(l.jeux), l.points];
}

/** Une ligne du tableau ; `avant` (les valeurs précédentes) décide des plaques qui basculent. */
export function ligneTableau(l: LigneTableau, avant: readonly string[] | null): string {
  const n = l.sets.length;
  // Un set de plus décale les colonnes : dans ce cas toutes les plaques de droite basculent.
  const meme = !!avant && avant.length === n + 2;
  const tourne = (k: number, v: string): boolean => !!avant && (!meme || avant[k] !== v);
  const sets = l.sets.map((s, k) => plaque(s.jeux, `set${s.gagne ? ' won' : ''}`, tourne(k, String(s.jeux)))).join('');
  const dit = `${l.nom}${l.service ? ', au service' : ''} : ${l.sets.map((s) => s.jeux).join(' ')} ${l.jeux} jeux${l.points ? `, ${l.points}` : ''}`.replace(/\s+/g, ' ');
  return `<div class="row${l.service ? ' serving' : ''}" role="row" aria-label="${esc(dit)}">
      <span class="dot"></span><span class="nm" style="--c:${esc(l.couleur)}">${esc(l.nom)}</span>
      ${sets}${plaque(l.jeux, 'games', tourne(n, String(l.jeux)))}${plaque(l.points, 'pts', tourne(n + 1, l.points))}</div>`;
}
