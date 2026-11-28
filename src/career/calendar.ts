import type { EventDef, Tier } from './types';

/** Calendrier d'une saison : 8 tournois puis la Couronne Solaire (masters des 8 meilleurs). */
export const CALENDAR: readonly EventDef[] = [
  { id: 'vieux-port', name: 'Challenger du Vieux-Port', venueId: 'port-soleil', tier: 'challenger' },
  { id: 'dunes', name: 'Open des Dunes', venueId: 'ambre', tier: 'open' },
  { id: 'verdelys', name: 'Grand Prix de Verdelys', venueId: 'verdelys', tier: 'majeur' },
  { id: 'aurores', name: 'Challenger des Aurores', venueId: 'boreal', tier: 'challenger' },
  { id: 'lumen', name: 'Open de Lumen', venueId: 'lumen', tier: 'open' },
  { id: 'azur', name: 'Majeur d’Azur', venueId: 'azur', tier: 'majeur' },
  { id: 'port-soleil', name: 'Open de Port-Soleil', venueId: 'port-soleil', tier: 'open' },
  { id: 'nuit-polaire', name: 'Majeur de la Nuit Polaire', venueId: 'boreal', tier: 'majeur' },
  { id: 'couronne', name: 'Couronne Solaire', venueId: 'couronne', tier: 'couronne' },
];

export const TIER_LABEL: Record<Tier, string> = { challenger: 'Challenger', open: 'Open 500', majeur: 'Majeur 1000', couronne: 'Masters' };

/** Points et gains par tour atteint : [quart perdu, demi perdue, finale perdue, titre]. */
export const TIER_POINTS: Record<Tier, [number, number, number, number]> = {
  challenger: [20, 45, 80, 150],
  open: [45, 90, 180, 320],
  majeur: [90, 180, 380, 700],
  couronne: [200, 400, 650, 1000],
};
export const TIER_COINS: Record<Tier, [number, number, number, number]> = {
  challenger: [30, 60, 110, 200],
  open: [60, 120, 220, 380],
  majeur: [120, 240, 450, 800],
  couronne: [250, 450, 700, 1200],
};

/** Classement requis pour entrer directement dans le tableau (sinon qualifications). */
export const TIER_CUTOFF: Record<Tier, number> = { challenger: 32, open: 20, majeur: 12, couronne: 8 };

export function eventById(id: string): EventDef {
  const e = CALENDAR.find((q) => q.id === id);
  if (!e) throw new Error(`Tournoi inconnu : ${id}`);
  return e;
}
