/**
 * L'accueil est une affiche de tournoi des années 30, lithographiée sur papier crème.
 * Les lignes du court servent de grille : couloirs sur les bords, ligne de fond sous
 * l'en-tête, filet sous l'image, carrés de service pour les chiffres du tournoi.
 * Sous l'affiche, le tableau de score en bois peint porte le menu : un volet par entrée.
 */
import { esc } from '../dom';
import { plaque, volet } from './volet';
import { ECHANGE } from './mouvement';
import type { TitleEntry, TitleMenu } from '../../game/accueil';

export interface AfficheInfos {
  /** Illustration peinte du titre (ou null : le match de démonstration prend sa place). */
  art: string | null;
  joueurs: number;
  courts: number;
  tournois: number;
}

const carre = (n: number, mot: string): string => `<li><b>${n}</b><span>${esc(mot)}</span></li>`;

export function affiche(i: AfficheInfos): string {
  return `<header class="affiche">
      <p class="affiche-tete"><span>Grand tournoi de tennis</span><span>Entrée libre</span></p>
      <div class="affiche-image"${i.art ? ` style="background-image:url('${i.art}')"` : ''}>${i.art ? '' : '<canvas class="attract" aria-hidden="true"></canvas>'}</div>
      <div class="logo"><h1>Balle de <em>match</em></h1><p>Tennis arcade en tournoi</p></div>
      <ul class="affiche-carres" aria-label="Le tournoi en chiffres">${carre(i.joueurs, 'joueurs')}${carre(i.courts, 'courts')}${carre(i.tournois, 'tournois')}</ul>
    </header>`;
}

const entree = (e: TitleEntry, cls: string): string => volet({ act: e.act, label: e.label, testid: e.testid, cls });

/** Le tableau de score qui porte le menu : en-tête peint, grand volet, puis les petits. */
export function tableauMenu(menu: TitleMenu): string {
  const long = menu.primary.label.length > 10 ? ' long' : '';
  return `<div class="tableau-menu">
      <p class="tableau-tete"><span>Court central</span><span class="echange" data-testid="echange" aria-hidden="true">${plaque(ECHANGE[0]![0])}${plaque(ECHANGE[0]![1])}</span></p>
      <p class="tableau-pied">Clavier · manette · tactile</p>
    </div>
    <div class="title-cta">${entree(menu.primary, `primary big play${long}`)}</div>
    <nav class="menu" aria-label="Autres modes">${menu.secondary.map((e) => entree(e, 'glass')).join('')}</nav>`;
}
