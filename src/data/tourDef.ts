/** Apparence et coup signature des joueurs générés du circuit. */
import { playerById, type PlayerDef, type SpecialKind, type Style } from './players';
import type { TourPlayer } from '../career/types';
import { hashString, Rng } from '../core/rng';

const STYLE_SPECIAL: Record<Style, SpecialKind> = {
  polyvalent: 'eclair',
  puissance: 'flamme',
  defense: 'mirage',
  'service-volee': 'vague',
  lifteur: 'rebond',
  toucher: 'feinte',
  canonnier: 'seisme',
  magicien: 'plume',
};
const SKINS = ['#f0c9a6', '#e9c49c', '#c98b5e', '#9c6b46', '#5b3a25', '#eac2a0', '#f3d2b5'];
const HAIRS = ['#1d1a1a', '#5a3a22', '#b4361f', '#e9cf7a', '#8a5a2b', '#2a1c14', '#d9d0c0'];
const STYLES: PlayerDef['hair'][] = ['court', 'bandeau', 'boucles', 'carre', 'chignon', 'bandana', 'barbe', 'tresse'];
const SHORTS = ['#f4ead2', '#1f3a5f', '#2b2140', '#f4ead2', '#1b1b1f'];

export function defForTour(tp: TourPlayer): PlayerDef {
  if (tp.defId) return playerById(tp.defId);
  const r = new Rng(hashString(tp.id + tp.name));
  return {
    id: tp.id,
    name: tp.name,
    short: tp.name.split(' ')[0]!,
    origin: tp.country,
    style: tp.style,
    lefty: tp.lefty,
    stats: { ...tp.stats },
    special: STYLE_SPECIAL[tp.style],
    bio: '',
    colors: { shirt: tp.shirt, shorts: r.pick(SHORTS), accent: r.pick(['#f4ead2', '#f2b632', '#e4572e', '#2bb3a3']), skin: r.pick(SKINS), hair: r.pick(HAIRS) },
    hair: r.pick(STYLES),
    height: r.range(0.94, 1.08),
  };
}
