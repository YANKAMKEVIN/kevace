/** Progression : expérience, niveaux, points de statistiques et équipement. */
import { STAT_KEYS, STAT_MAX, playerById, type Stats, type StatKey } from '../data/players';
import type { CareerState, GearDef, GearSlot } from './types';

export const GEAR: readonly GearDef[] = [
  { id: 'raq-1', slot: 'raquette', name: 'Raquette Brise', price: 150, bonus: { control: 1 }, desc: 'Cadre léger et précis.' },
  { id: 'raq-2', slot: 'raquette', name: 'Raquette Tempête', price: 450, bonus: { power: 1, control: 1 }, desc: 'Plus de masse en tête.' },
  { id: 'raq-3', slot: 'raquette', name: 'Raquette Zénith', price: 1100, bonus: { power: 2, control: 1 }, desc: 'Le cadre des champions.' },
  { id: 'cor-1', slot: 'cordage', name: 'Cordage Torsadé', price: 120, bonus: { spin: 1 }, desc: 'Mord la balle.' },
  { id: 'cor-2', slot: 'cordage', name: 'Cordage Spirale', price: 400, bonus: { spin: 1, touch: 1 }, desc: 'Effets et sensations.' },
  { id: 'cor-3', slot: 'cordage', name: 'Cordage Comète', price: 950, bonus: { spin: 2, power: 1 }, desc: 'Lift dévastateur.' },
  { id: 'cha-1', slot: 'chaussures', name: 'Semelles Vives', price: 140, bonus: { speed: 1 }, desc: 'Premiers pas plus rapides.' },
  { id: 'cha-2', slot: 'chaussures', name: 'Baskets Sirocco', price: 420, bonus: { speed: 1, control: 1 }, desc: 'Appuis stables en glissade.' },
  { id: 'cha-3', slot: 'chaussures', name: 'Ailes de Mercure', price: 1000, bonus: { speed: 2 }, desc: 'On ne vous voit plus courir.' },
  { id: 'poi-1', slot: 'poignet', name: 'Poignet Corail', price: 130, bonus: { serve: 1 }, desc: 'Lancer de balle plus régulier.' },
  { id: 'poi-2', slot: 'poignet', name: 'Poignet Ambre', price: 380, bonus: { serve: 1, touch: 1 }, desc: 'Toucher de soie au filet.' },
  { id: 'poi-3', slot: 'poignet', name: 'Poignet Solaire', price: 900, bonus: { serve: 2, power: 1 }, desc: 'Service de canonnier.' },
];

export const SLOT_LABEL: Record<GearSlot, string> = { raquette: 'Raquette', cordage: 'Cordage', chaussures: 'Chaussures', poignet: 'Poignet' };

export function gearById(id: string): GearDef {
  const g = GEAR.find((q) => q.id === id);
  if (!g) throw new Error(`Équipement inconnu : ${id}`);
  return g;
}

export const zeroStats = (): Stats => ({ power: 0, speed: 0, control: 0, spin: 0, serve: 0, touch: 0 });

/** Plafond des points investis par statistique (au-delà de la base). */
export function allocCap(c: CareerState, k: StatKey): number {
  return STAT_MAX - playerById(c.playerId).stats[k];
}

/** Statistiques effectives : base + points investis + équipement (plafond 11 avec l'équipement). */
export function effectiveStats(c: CareerState): Stats {
  const base = playerById(c.playerId).stats;
  const out = zeroStats();
  for (const k of STAT_KEYS) out[k] = Math.min(STAT_MAX, base[k] + c.alloc[k]);
  for (const id of Object.values(c.equipped)) {
    if (!id) continue;
    const g = gearById(id);
    for (const [k, v] of Object.entries(g.bonus) as [StatKey, number][]) out[k] = Math.min(STAT_MAX + 1, out[k] + v);
  }
  return out;
}

export const xpForLevel = (level: number): number => Math.round(120 + level * 60 + level * level * 6);
export const MAX_LEVEL = 30;

/** Ajoute de l'expérience ; renvoie le nombre de niveaux gagnés. */
export function addXp(c: CareerState, xp: number): number {
  let gained = 0;
  c.xp += xp;
  while (c.level < MAX_LEVEL && c.xp >= xpForLevel(c.level)) {
    c.xp -= xpForLevel(c.level);
    c.level++;
    c.statPoints += 2;
    gained++;
  }
  if (c.level >= MAX_LEVEL) c.xp = 0;
  return gained;
}

export function allocate(c: CareerState, k: StatKey): boolean {
  if (c.statPoints <= 0 || c.alloc[k] >= allocCap(c, k)) return false;
  c.alloc[k]++;
  c.statPoints--;
  return true;
}

export function buy(c: CareerState, id: string): { ok: boolean; why?: string } {
  const g = gearById(id);
  if (c.owned.includes(id)) return { ok: false, why: 'Déjà acheté' };
  if (c.coins < g.price) return { ok: false, why: 'Pas assez de pièces' };
  c.coins -= g.price;
  c.owned.push(id);
  c.equipped[g.slot] = id;
  return { ok: true };
}

export function equip(c: CareerState, id: string): boolean {
  if (!c.owned.includes(id)) return false;
  c.equipped[gearById(id).slot] = id;
  return true;
}

/** Expérience gagnée après un match. */
export function matchXp(won: boolean, gamesWon: number, perfects: number, specials: number): number {
  return (won ? 70 : 28) + gamesWon * 6 + Math.min(10, perfects) * 2 + specials * 3;
}
