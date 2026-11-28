/** Le circuit : 31 adversaires (les 7 autres héros + 24 joueurs générés) et le classement. */
import { PLAYERS, STAT_KEYS, overall, type Stats, type Style } from '../data/players';
import { Rng } from '../core/rng';
import { clamp } from '../core/math';
import { YOU, type TourPlayer } from './types';

const FIRST = ['Léo', 'Maël', 'Nora', 'Iris', 'Hugo', 'Sacha', 'Lina', 'Noé', 'Elio', 'Yasmine', 'Malo', 'Ana', 'Rui', 'Aya', 'Teo', 'Milo', 'Jade', 'Oscar', 'Nils', 'Vera', 'Kofi', 'Selma', 'Dario', 'Lou', 'Ezra', 'Inaya', 'Pavel', 'Romy'];
const LAST = ['Arcos', 'Belmonte', 'Corvin', 'Duval', 'Esteban', 'Falk', 'Garnier', 'Holm', 'Ibarra', 'Jansen', 'Kader', 'Lindqvist', 'Moreau', 'Navarro', 'Okoye', 'Petrov', 'Quist', 'Rinaldi', 'Sato', 'Tavares', 'Ulloa', 'Varga', 'Weiss', 'Yilmaz', 'Zhou', 'Achour', 'Brenner', 'Castell'];
const COUNTRIES = ['Valcorte', 'Kaïto', 'Costa Verde', 'Nordhavn', 'Lindau', 'Belle-Rive', 'El Ambar', 'Solaria', 'Cap Azur', 'Lagos-sur-Mer'];
const SHIRTS = ['#e4572e', '#2bb3a3', '#f2b632', '#6a3d9a', '#2e8b57', '#1f3a5f', '#f27ba6', '#a48fd1', '#d4a72c', '#7fd1b9', '#c8643b', '#3f8fd1'];

const TEMPLATES: Record<Style, Stats> = {
  polyvalent: { power: 6, speed: 6, control: 6, spin: 6, serve: 6, touch: 6 },
  puissance: { power: 8, speed: 5, control: 5, spin: 6, serve: 7, touch: 4 },
  defense: { power: 4, speed: 8, control: 7, spin: 6, serve: 4, touch: 6 },
  'service-volee': { power: 6, speed: 6, control: 5, spin: 4, serve: 8, touch: 7 },
  lifteur: { power: 6, speed: 6, control: 6, spin: 8, serve: 5, touch: 4 },
  toucher: { power: 4, speed: 6, control: 7, spin: 7, serve: 5, touch: 8 },
  canonnier: { power: 8, speed: 4, control: 4, spin: 5, serve: 9, touch: 5 },
  magicien: { power: 5, speed: 6, control: 6, spin: 8, serve: 5, touch: 7 },
};

export function generateTour(heroId: string, seed: number): TourPlayer[] {
  const rng = new Rng(seed);
  const tour: TourPlayer[] = [];
  const names = new Set<string>();
  // Les 7 autres héros : têtes de série du circuit.
  const heroes = PLAYERS.filter((p) => p.id !== heroId);
  heroes.forEach((p, i) => {
    tour.push({
      id: p.id, name: p.name, defId: p.id, style: p.style, lefty: p.lefty, stats: { ...p.stats },
      rating: clamp(1.0 - i * 0.035 + rng.range(-0.03, 0.03), 0.6, 1.05),
      points: 0, shirt: p.colors.shirt, country: p.origin,
    });
  });
  const styles = Object.keys(TEMPLATES) as Style[];
  for (let i = 0; i < 24; i++) {
    let name = '';
    do name = `${rng.pick(FIRST)} ${rng.pick(LAST)}`;
    while (names.has(name));
    names.add(name);
    const style = rng.pick(styles);
    const base = TEMPLATES[style];
    const lvl = 1 - i / 24;
    const stats = {} as Stats;
    for (const k of STAT_KEYS) stats[k] = clamp(Math.round(base[k] - 1.5 + lvl * 1.5 + rng.range(-1, 1)), 2, 9);
    tour.push({
      id: `t${i}`, name, defId: null, style, lefty: rng.chance(0.2), stats,
      rating: clamp(0.58 + lvl * 0.3 + rng.range(-0.04, 0.04), 0.55, 0.92),
      points: 0, shirt: rng.pick(SHIRTS), country: rng.pick(COUNTRIES),
    });
  }
  // Points de départ : reflet de la hiérarchie initiale.
  tour.sort((a, b) => b.rating - a.rating);
  tour.forEach((p, i) => (p.points = Math.round(1800 - i * 55 + rng.range(-20, 20))));
  return tour;
}

/** Classement : liste triée des identifiants (joueur humain inclus avec ses points). */
export function rankingOrder(tour: TourPlayer[], yourPoints: number): { id: string; points: number }[] {
  const rows = tour.map((p) => ({ id: p.id, points: p.points }));
  rows.push({ id: YOU, points: yourPoints });
  rows.sort((a, b) => b.points - a.points || a.id.localeCompare(b.id));
  return rows;
}

export function rankOf(tour: TourPlayer[], yourPoints: number, id = YOU): number {
  return rankingOrder(tour, yourPoints).findIndex((r) => r.id === id) + 1;
}

/** Force globale (pour les simulations rapides). */
export function strength(p: { stats: Stats; rating: number }): number {
  return p.rating * 0.7 + (overall(p.stats) / 100) * 0.45;
}
