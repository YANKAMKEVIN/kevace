/**
 * Réalisation « télé » du match : entrée sur le court (la caméra descend du décor peint vers le jeu),
 * cadre qui suit l'échange, resserrement sur les balles importantes, coup de zoom et ralenti sur les
 * points décisifs, public qui se lève. Tout se fait par une transformation de l'image finale :
 * le décor pré-rendu n'est jamais recalculé (aucun coût sur téléphone).
 * Les courbes sont des fonctions pures testées.
 */
import { clamp } from '../core/math';

export interface View {
  /** Agrandissement autour du centre de l'écran (≥ 1). */
  zoom: number;
  /** Décalage de l'image en px CSS. */
  ox: number;
  oy: number;
}

/** Cadre de repos : un rien de marge pour pouvoir suivre la balle sans jamais montrer le bord de l'image. */
export const REST_ZOOM = 1.035;
export const INTRO_S = 2.6;
const INTRO_ZOOM = 1.9;

const smooth = (k: number): number => { const t = clamp(k, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };

/** Garde l'écran entièrement couvert par l'image agrandie. */
export function clampView(v: View, w: number, h: number): View {
  const zoom = Math.max(1, v.zoom);
  const mx = ((zoom - 1) * w) / 2;
  const my = ((zoom - 1) * h) / 2;
  return { zoom, ox: clamp(v.ox, -mx, mx), oy: clamp(v.oy, -my, my) };
}

/** Entrée sur le court : part du haut du décor (ciel, tribunes), glisse de côté et descend jusqu'au cadre de jeu. */
export function introView(t: number, w: number, h: number): View {
  const k = smooth(t / INTRO_S);
  const zoom = INTRO_ZOOM + (REST_ZOOM - INTRO_ZOOM) * k;
  const my = ((zoom - 1) * h) / 2;
  const mx = ((zoom - 1) * w) / 2;
  return clampView({ zoom, ox: -mx * 0.55 * (1 - k), oy: my * (1 - k) }, w, h);
}

/** Vitesse du temps pendant un ralenti de `total` s dont il reste `left` s : 0,3, puis retour progressif à 1. */
export function slowScale(left: number, total: number): number {
  if (left <= 0 || total <= 0) return 1;
  const out = Math.min(0.35, total / 2);
  return left >= out ? 0.3 : 1 - 0.7 * (left / out);
}

/** Hauteur du saut (0 … 1) d'un bloc de spectateurs : une ola qui court le long des rangs. */
export function crowdLift(cheer: number, col: number, row: number, t: number): number {
  if (cheer <= 0) return 0;
  return clamp(cheer, 0, 1) * Math.max(0, Math.sin(t * 9 - col * 0.55 + row * 1.3));
}

export type PointWeight = 'normal' | 'fort' | 'decisif';

export class Director {
  private introT = INTRO_S;
  private punch = 0;
  private focusX = 0;
  private focusY = 0;
  private slowLeft = 0;
  private slowTotal = 0;
  private pan = 0;
  private tension = 0;
  /** Enthousiasme du public (0 … 1). */
  cheer = 0;
  /** Effets réduits (qualité basse, mode accéléré) : cadre fixe, pas de ralenti. */
  calm = false;

  startIntro(): void { this.introT = 0; }
  skipIntro(): void { this.introT = INTRO_S; }
  get introActive(): boolean { return this.introT < INTRO_S; }
  /** Avancement de l'entrée (0 … 1). */
  get introK(): number { return clamp(this.introT / INTRO_S, 0, 1); }

  /** Un point vient de se finir ; (fx, fy) = endroit de l'écran à mettre en valeur, en fraction de l'écran. */
  point(weight: PointWeight, fx = 0.5, fy = 0.5): void {
    this.cheer = Math.max(this.cheer, weight === 'normal' ? 0.45 : 1);
    if (this.calm || weight === 'normal') return;
    this.punch = weight === 'decisif' ? 1 : 0.45;
    this.focusX = clamp(fx, 0, 1);
    this.focusY = clamp(fy, 0, 1);
    if (weight === 'decisif') { this.slowTotal = 1.1; this.slowLeft = 1.1; }
  }

  /** Vitesse du temps de jeu à appliquer (1 = normal). */
  get timeScale(): number { return this.calm ? 1 : slowScale(this.slowLeft, this.slowTotal); }

  /** dt réel ; ballN = position horizontale de la balle (−1 … 1) ; tense = balle de set ou de match en cours. */
  update(dt: number, ballN: number, tense: boolean): void {
    if (this.introT < INTRO_S) this.introT = Math.min(INTRO_S, this.introT + dt);
    this.slowLeft = Math.max(0, this.slowLeft - dt);
    this.punch = Math.max(0, this.punch - dt * (this.slowLeft > 0 ? 0.25 : 1.6));
    this.cheer = Math.max(0, this.cheer - dt * 0.55);
    this.pan += (clamp(ballN, -1, 1) - this.pan) * Math.min(1, dt * 2.2);
    this.tension += ((tense ? 1 : 0) - this.tension) * Math.min(1, dt * 1.5);
  }

  view(w: number, h: number): View {
    if (this.introActive) return introView(this.introT, w, h);
    if (this.calm) return { zoom: 1, ox: 0, oy: 0 };
    const p = smooth(this.punch);
    const zoom = REST_ZOOM + 0.04 * this.tension + 0.16 * p;
    const mx = ((zoom - 1) * w) / 2;
    return clampView({
      zoom,
      ox: -this.pan * mx * 0.7 * (1 - p) + (0.5 - this.focusX) * w * (zoom - 1) * p,
      oy: (0.5 - this.focusY) * h * (zoom - 1) * p,
    }, w, h);
  }
}
