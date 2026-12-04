/**
 * Accueil (module pur) : un seul gros bouton d'action, qui dépend de l'avancée du joueur.
 * - nouveau joueur : « Servir » (le verbe du court, à la place de « Jouer ») lance tout de suite un premier match guidé ;
 * - carrière en cours : « Reprendre la carrière » rouvre la plus récente ;
 * - sinon : « Carrière ».
 * Les autres entrées passent en boutons discrets sous le bouton principal.
 */
export type TitleAct = 'first' | 'resume' | 'career' | 'quick' | 'duo' | 'drills' | 'help' | 'options';

export interface TitleEntry {
  act: TitleAct;
  label: string;
  testid: string;
}

export interface TitleMenu {
  primary: TitleEntry;
  secondary: TitleEntry[];
}

/** Le verbe du jeu : sur ce court, on ne « joue » pas, on sert. */
export const VERBE = 'Servir';

const CAREER: TitleEntry = { act: 'career', label: 'Carrière', testid: 'career' };
const OTHERS: TitleEntry[] = [
  { act: 'quick', label: 'Match rapide', testid: 'quick' },
  { act: 'duo', label: 'Deux joueurs', testid: 'duo' },
  { act: 'drills', label: 'Défis', testid: 'drills' },
  { act: 'help', label: 'Aide', testid: 'help' },
  { act: 'options', label: 'Options', testid: 'options' },
];

export function titleMenu(hasCareer: boolean, seenTutorial: boolean): TitleMenu {
  if (hasCareer) return { primary: { act: 'resume', label: 'Reprendre la carrière', testid: 'resume-career' }, secondary: [CAREER, ...OTHERS] };
  if (!seenTutorial) return { primary: { act: 'first', label: VERBE, testid: 'play' }, secondary: [CAREER, ...OTHERS] };
  return { primary: CAREER, secondary: OTHERS };
}

/** L'emplacement de la carrière jouée le plus récemment, ou null. */
export function latestSlot(slots: readonly ({ slot: number; updatedAt: number } | null)[]): number | null {
  let best: { slot: number; updatedAt: number } | null = null;
  for (const s of slots) if (s && (!best || s.updatedAt > best.updatedAt)) best = s;
  return best ? best.slot : null;
}
