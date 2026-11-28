/** Les courts du Circuit Soleil : chaque surface change le rebond et la vitesse de la balle. */

export type Surface = 'terre' | 'gazon' | 'dur' | 'moquette' | 'sable';
export interface SurfaceDef {
  name: string;
  /** Restitution verticale au rebond. */
  cor: number;
  /** Part de vitesse horizontale conservée au rebond. */
  keep: number;
  /** Multiplicateur de l'effet (lift/slice) au rebond. */
  grip: number;
  label: string;
}
export const SURFACES: Record<Surface, SurfaceDef> = {
  terre: { name: 'Terre battue', cor: 0.78, keep: 0.68, grip: 1.25, label: 'Lente, rebond haut' },
  gazon: { name: 'Gazon', cor: 0.6, keep: 0.86, grip: 0.8, label: 'Rapide, rebond bas' },
  dur: { name: 'Dur', cor: 0.7, keep: 0.78, grip: 1, label: 'Équilibrée' },
  moquette: { name: 'Moquette', cor: 0.64, keep: 0.84, grip: 0.9, label: 'Très rapide' },
  sable: { name: 'Argile d’ambre', cor: 0.74, keep: 0.72, grip: 1.15, label: 'Lente, imprévisible' },
};

export type Sky = 'jour' | 'matin' | 'couchant' | 'nuit' | 'interieur' | 'or';
export interface VenueDef {
  id: string;
  name: string;
  city: string;
  surface: Surface;
  sky: Sky;
  /** Palette : court intérieur, couloirs/extérieur, lignes, ciel haut, ciel bas, décor 1, décor 2, foule. */
  pal: { court: string; outer: string; line: string; skyTop: string; skyLow: string; deco1: string; deco2: string; crowd: string };
  desc: string;
}

export const VENUES: readonly VenueDef[] = [
  {
    id: 'port-soleil', name: 'Port-Soleil', city: 'Port-Soleil', surface: 'terre', sky: 'jour',
    pal: { court: '#c8643b', outer: '#b5552f', line: '#f7efe0', skyTop: '#f6d9a8', skyLow: '#fbe9c8', deco1: '#2a8c8c', deco2: '#f4ead2', crowd: '#8c3b26' },
    desc: 'La terre battue du vieux port, entre les voiliers et les façades ocre.',
  },
  {
    id: 'verdelys', name: 'Jardins de Verdelys', city: 'Verdelys', surface: 'gazon', sky: 'matin',
    pal: { court: '#5f9a4a', outer: '#4f8a3d', line: '#fbfaf2', skyTop: '#bfe0e6', skyLow: '#eef4e2', deco1: '#2f5e35', deco2: '#e9e2c8', crowd: '#2c4a2a' },
    desc: 'Un gazon tondu à la main, des haies taillées et un pavillon de bois blanc.',
  },
  {
    id: 'azur', name: 'Azur Arena', city: 'Cap Azur', surface: 'dur', sky: 'jour',
    pal: { court: '#2f6fb3', outer: '#3f8f6f', line: '#ffffff', skyTop: '#8fd0e8', skyLow: '#e6f6f6', deco1: '#1e5a8a', deco2: '#f2c14e', crowd: '#24476b' },
    desc: 'Le stade moderne au bord de la mer, sous les palmiers et le grand soleil.',
  },
  {
    id: 'ambre', name: 'Oasis d’Ambre', city: 'El Ambar', surface: 'sable', sky: 'couchant',
    pal: { court: '#d08a3c', outer: '#b8732f', line: '#fff4de', skyTop: '#6b3f7a', skyLow: '#f59e5b', deco1: '#7a3b4f', deco2: '#f6c36a', crowd: '#5a2f3c' },
    desc: 'Une argile dorée au milieu des dunes, quand le soleil plonge derrière les palmiers.',
  },
  {
    id: 'boreal', name: 'Dôme Boréal', city: 'Nordhavn', surface: 'moquette', sky: 'interieur',
    pal: { court: '#3a5f7a', outer: '#28455a', line: '#e8f6ff', skyTop: '#0f2433', skyLow: '#1d4a5a', deco1: '#56e0c0', deco2: '#9b7bd8', crowd: '#14303f' },
    desc: 'Une moquette ultra-rapide sous une coupole où dansent les aurores.',
  },
  {
    id: 'lumen', name: 'Toit de Lumen', city: 'Lumen', surface: 'dur', sky: 'nuit',
    pal: { court: '#7a2f5a', outer: '#3b2550', line: '#fff0f8', skyTop: '#130f2a', skyLow: '#3a2456', deco1: '#f27ba6', deco2: '#5ad1e6', crowd: '#22183a' },
    desc: 'Un court suspendu au sommet d’une tour, au-dessus des lumières de la ville.',
  },
  {
    id: 'couronne', name: 'Arène de la Couronne', city: 'Solaria', surface: 'dur', sky: 'or',
    pal: { court: '#a33b3b', outer: '#2f5f4f', line: '#fff6dc', skyTop: '#e78a3a', skyLow: '#fbd38a', deco1: '#d4a72c', deco2: '#f4ead2', crowd: '#5a2a24' },
    desc: 'Le temple du circuit. Seuls les huit meilleurs y entrent pour la Couronne Solaire.',
  },
];

export function venueById(id: string): VenueDef {
  const v = VENUES.find((q) => q.id === id);
  if (!v) throw new Error(`Court inconnu : ${id}`);
  return v;
}
