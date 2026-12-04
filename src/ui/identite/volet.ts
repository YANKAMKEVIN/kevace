/**
 * Volet de tableau de score : la plaque peinte, pendue à deux pitons, qui sert de bouton
 * partout dans le jeu. Les chiffres du tableau sont des « plaques » plus petites, fendues
 * par leur charnière ; une plaque dont la valeur change bascule (classe `bascule`).
 * Module pur (chaînes HTML) : il se teste sans navigateur.
 */
import { esc } from '../dom';

export interface VoletDef {
  act: string;
  label: string;
  testid?: string;
  /** Classes d'habillage en plus de `btn` (ex. « primary big play », « glass »). */
  cls?: string;
  /** Nom accessible, quand le libellé visible ne suffit pas (pictogramme seul). */
  aria?: string;
  disabled?: boolean;
}

/** Un bouton-volet. Toujours un vrai `<button type="button">`, donc atteignable au clavier. */
export function volet(d: VoletDef): string {
  const attrs = [
    'type="button"',
    `class="btn${d.cls ? ` ${d.cls}` : ''}"`,
    `data-act="${esc(d.act)}"`,
    d.testid ? `data-testid="${esc(d.testid)}"` : '',
    d.aria ? `aria-label="${esc(d.aria)}"` : '',
    d.disabled ? 'disabled' : '',
  ].filter(Boolean);
  return `<button ${attrs.join(' ')}>${esc(d.label)}</button>`;
}

/** Une plaque à chiffre (ou à mot court) ; `bascule` la fait tourner sur sa charnière. */
export function plaque(valeur: string | number, cls = '', bascule = false): string {
  return `<span class="plaque${cls ? ` ${cls}` : ''}${bascule ? ' bascule' : ''}">${esc(valeur)}</span>`;
}

/**
 * Remplace le texte d'une plaque déjà à l'écran et la fait basculer si la valeur change.
 * Retire puis remet la classe pour rejouer l'animation (coupée par le CSS en mouvement réduit).
 */
export function tournerPlaque(el: HTMLElement, valeur: string): boolean {
  if (el.textContent === valeur) return false;
  el.textContent = valeur;
  el.classList.remove('bascule');
  void el.offsetWidth;
  el.classList.add('bascule');
  return true;
}
