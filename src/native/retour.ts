/** Ce que fait le bouton retour du téléphone. */
export type ActionRetour = 'quitter' | 'pause' | 'reprendre' | 'bouton' | 'titre' | 'rien';

/** Ce que voit le joueur au moment d'appuyer sur retour. */
export interface EtatRetour {
  /** Écran affiché. */
  ecran: string;
  /** En match : pause affichée ; match terminé (le résultat arrive). */
  pause: boolean;
  fini: boolean;
  /** L'écran a son propre bouton « Retour » (ou « Menu », « Continuer »…). */
  bouton: boolean;
}

/**
 * Bouton retour : en plein match, il met en pause puis reprend (jamais d'abandon accidentel) ;
 * ailleurs, il fait comme le bouton « Retour » de l'écran ; au titre, il quitte l'appli.
 */
export function actionRetour(e: EtatRetour): ActionRetour {
  switch (e.ecran) {
    case 'title': return 'quitter';
    case 'match': return e.fini ? 'rien' : e.pause ? 'reprendre' : 'pause';
    default: return e.bouton ? 'bouton' : 'titre';
  }
}

/** Boutons « retour » des écrans, du plus naturel au repli. */
export const BOUTONS_RETOUR = ['[data-act=back]', '[data-testid=hub-menu]', '[data-testid=close-event]', '[data-testid=continue-result]'] as const;
