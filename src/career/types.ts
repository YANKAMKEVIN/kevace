import type { Stats, StatKey, Style } from '../data/players';

export type Tier = 'challenger' | 'open' | 'majeur' | 'couronne';
export type Difficulty = 'facile' | 'normal' | 'difficile' | 'legende';

export interface TourPlayer {
  id: string;
  name: string;
  /** Joueur jouable associé (portrait, coup signature), ou null pour un joueur généré. */
  defId: string | null;
  style: Style;
  lefty: boolean;
  stats: Stats;
  /** Habileté de base de l'IA (0,55 .. 1,05). */
  rating: number;
  points: number;
  /** Couleurs du maillot pour les joueurs générés. */
  shirt: string;
  country: string;
}

export interface EventDef {
  id: string;
  name: string;
  venueId: string;
  tier: Tier;
}

export type Round = 'qualif' | 'quart' | 'demi' | 'finale';
export const ROUND_LABEL: Record<Round, string> = { qualif: 'Qualifications', quart: 'Quart de finale', demi: 'Demi-finale', finale: 'Finale' };

export interface DrawMatch {
  a: string;
  b: string;
  winner: string | null;
  score: string;
}

export interface TournamentRun {
  eventId: string;
  /** Tableau de 8 : quarts (4), demis (2), finale (1). */
  rounds: DrawMatch[][];
  /** Index du tour en cours (0 = quarts). Qualification : -1. */
  current: number;
  qualif: DrawMatch | null;
  eliminated: boolean;
  champion: string | null;
}

export interface SeasonResult {
  season: number;
  eventId: string;
  reached: Round | 'titre' | 'absent';
  points: number;
  coins: number;
}

export interface CareerTotals {
  matches: number;
  wins: number;
  aces: number;
  winners: number;
  specials: number;
  perfects: number;
  titles: number;
  majors: number;
  crowns: number;
  bestRank: number;
  longestRally: number;
  fastestServe: number;
  setsLost0: number;
  comebacks: number;
}

export interface CareerState {
  playerId: string;
  /** Statistiques investies (en plus de la base du joueur). */
  alloc: Stats;
  level: number;
  xp: number;
  statPoints: number;
  coins: number;
  /** Points de classement du joueur. */
  points: number;
  owned: string[];
  equipped: Partial<Record<GearSlot, string>>;
  season: number;
  /** Index de l'évènement dans le calendrier de la saison. */
  week: number;
  difficulty: Difficulty;
  tour: TourPlayer[];
  run: TournamentRun | null;
  results: SeasonResult[];
  achievements: string[];
  totals: CareerTotals;
  news: string[];
  /** Grand Chelem Soleil déjà réalisé. */
  grandSlam: boolean;
  /** Défis d'entraînement : meilleure médaille par défi (0..3). */
  drills: Record<string, number>;
  seed: number;
}

export type GearSlot = 'raquette' | 'cordage' | 'chaussures' | 'poignet';
export interface GearDef {
  id: string;
  slot: GearSlot;
  name: string;
  price: number;
  bonus: Partial<Stats>;
  desc: string;
}

export const YOU = 'vous';
export type { StatKey };
