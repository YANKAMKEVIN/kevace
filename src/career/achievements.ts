import type { CareerState } from './types';

export interface AchievementDef {
  id: string;
  name: string;
  desc: string;
  test: (c: CareerState) => boolean;
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: 'premier', name: 'Premier point', desc: 'Gagner votre premier match sur le circuit.', test: (c) => c.totals.wins >= 1 },
  { id: 'dix', name: 'Habitué', desc: 'Gagner 10 matchs.', test: (c) => c.totals.wins >= 10 },
  { id: 'cinquante', name: 'Pilier du circuit', desc: 'Gagner 50 matchs.', test: (c) => c.totals.wins >= 50 },
  { id: 'titre', name: 'Premier trophée', desc: 'Remporter un tournoi.', test: (c) => c.totals.titles >= 1 },
  { id: 'cinq-titres', name: 'Collectionneur', desc: 'Remporter 5 tournois.', test: (c) => c.totals.titles >= 5 },
  { id: 'majeur', name: 'Majeur', desc: 'Remporter un tournoi Majeur.', test: (c) => c.totals.majors >= 1 },
  { id: 'couronne', name: 'La Couronne', desc: 'Remporter la Couronne Solaire.', test: (c) => c.totals.crowns >= 1 },
  { id: 'top10', name: 'Top 10', desc: 'Entrer dans le top 10 mondial.', test: (c) => c.totals.bestRank <= 10 },
  { id: 'numero1', name: 'Numéro 1', desc: 'Devenir numéro 1 mondial.', test: (c) => c.totals.bestRank === 1 },
  { id: 'aces', name: 'Pluie d’aces', desc: 'Servir 50 aces en carrière.', test: (c) => c.totals.aces >= 50 },
  { id: 'gagnants', name: 'Main chaude', desc: 'Frapper 150 coups gagnants.', test: (c) => c.totals.winners >= 150 },
  { id: 'soleil', name: 'Plein soleil', desc: 'Réussir 25 coups signature.', test: (c) => c.totals.specials >= 25 },
  { id: 'parfait', name: 'Timing d’horloger', desc: 'Réussir 200 frappes parfaites.', test: (c) => c.totals.perfects >= 200 },
  { id: 'marathon', name: 'Marathon', desc: 'Jouer un échange de 30 frappes.', test: (c) => c.totals.longestRally >= 30 },
  { id: 'canon', name: 'Canon', desc: 'Servir à plus de 230 km/h.', test: (c) => c.totals.fastestServe >= 230 },
  { id: 'niveau20', name: 'Vétéran', desc: 'Atteindre le niveau 20.', test: (c) => c.level >= 20 },
  { id: 'equipe', name: 'Tout équipé', desc: 'Porter 4 équipements de niveau 3.', test: (c) => Object.values(c.equipped).filter((g) => g?.endsWith('-3')).length >= 4 },
  { id: 'chelem', name: 'Grand Chelem Soleil', desc: 'Gagner les 3 Majeurs et la Couronne la même saison.', test: (c) => c.grandSlam },
];

/** Débloque les nouveaux succès ; renvoie leurs noms. */
export function checkAchievements(c: CareerState): string[] {
  const out: string[] = [];
  for (const a of ACHIEVEMENTS) {
    if (!c.achievements.includes(a.id) && a.test(c)) {
      c.achievements.push(a.id);
      out.push(a.name);
    }
  }
  return out;
}
