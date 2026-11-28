import type { CareerState } from '../career/types';
import { playerById } from '../data/players';
import { CALENDAR } from '../career/calendar';

/**
 * Sauvegarde versionnée : chaque emplacement contient une enveloppe { v, sum, data }
 * avec somme de contrôle ; une copie de secours est gardée et restaurée si
 * l'enveloppe principale est corrompue. Les anciennes versions sont migrées.
 */
export const SAVE_VERSION = 2;
export const SLOT_COUNT = 3;
const PREFIX = 'kevace.slot';
const SETTINGS_KEY = 'kevace.settings';
const PROFILE_KEY = 'kevace.profile';

export type MatchLength = 'eclair' | 'court' | 'normal' | 'long';
export const LENGTH_LABEL: Record<MatchLength, string> = { eclair: 'Éclair (2 jeux)', court: 'Court (3 jeux)', normal: 'Normal (4 jeux)', long: 'Long (6 jeux)' };
export const LENGTH_GAMES: Record<MatchLength, 2 | 3 | 4 | 6> = { eclair: 2, court: 3, normal: 4, long: 6 };

export interface Settings {
  master: number;
  music: number;
  sfx: number;
  /** Annonces vocales de l'arbitre (synthèse vocale du navigateur). */
  umpire: boolean;
  matchLength: MatchLength;
  decisivePoint: boolean;
  /** Placement automatique vers la balle (recommandé sur téléphone). */
  assistMove: boolean;
  /** Frappe automatique si aucun bouton n'est enfoncé. */
  autoSwing: boolean;
  vibration: boolean;
  showFps: boolean;
  leftHanded: boolean;
  quality: 'auto' | 'basse' | 'haute';
  /** Vitesse de jeu (1 = normale). */
  gameSpeed: number;
}

export interface Profile {
  /** Meilleure médaille par défi (0 à 3). */
  drills: Record<string, number>;
  exhibitions: number;
  exhibitionWins: number;
  seenTutorial: boolean;
}

export interface SaveData {
  version: number;
  createdAt: number;
  updatedAt: number;
  playTime: number;
  career: CareerState;
}

export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export function memoryStorage(): KV {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  };
}

export function browserStorage(): KV {
  try {
    const ls = globalThis.localStorage;
    const probe = '__kevace_probe__';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return ls;
  } catch {
    return memoryStorage();
  }
}

export function defaultSettings(touch = false): Settings {
  return {
    master: 0.8, music: 0.45, sfx: 0.85, umpire: true, matchLength: 'court', decisivePoint: false,
    assistMove: touch, autoSwing: false, vibration: true, showFps: false, leftHanded: false, quality: 'auto', gameSpeed: 1,
  };
}

export function defaultProfile(): Profile {
  return { drills: {}, exhibitions: 0, exhibitionWins: 0, seenTutorial: false };
}

export function checksum(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

type Migration = (d: Record<string, unknown>) => Record<string, unknown>;

/** Migrations successives : la clé est la version de départ. */
export const MIGRATIONS: Record<number, Migration> = {
  // v1 → v2 : ajout du Grand Chelem, des défis d'entraînement et des statistiques étendues.
  1: (d) => {
    const career = d.career as Record<string, unknown> & { totals: Record<string, number> };
    career.grandSlam = career.grandSlam ?? false;
    career.drills = career.drills ?? {};
    career.totals = { fastestServe: 0, longestRally: 0, setsLost0: 0, comebacks: 0, ...career.totals };
    return { ...d, version: 2 };
  },
};

export function migrate(raw: Record<string, unknown>): SaveData {
  let d = raw;
  let v = typeof d.version === 'number' ? d.version : 1;
  if (v > SAVE_VERSION) throw new Error(`Sauvegarde d'une version plus récente (${v})`);
  while (v < SAVE_VERSION) {
    const m = MIGRATIONS[v];
    if (!m) throw new Error(`Migration manquante depuis la version ${v}`);
    d = m(d);
    v = d.version as number;
  }
  validate(d);
  return d as unknown as SaveData;
}

export function validate(d: Record<string, unknown>): void {
  const c = d.career as CareerState | undefined;
  if (!c || typeof c !== 'object') throw new Error('Carrière absente');
  playerById(c.playerId);
  if (!Array.isArray(c.tour) || c.tour.length < 8) throw new Error('Circuit corrompu');
  if (typeof c.week !== 'number' || c.week < 0 || c.week >= CALENDAR.length) throw new Error('Semaine invalide');
  if (typeof c.points !== 'number' || typeof c.coins !== 'number') throw new Error('Compteurs invalides');
}

const key = (slot: number): string => `${PREFIX}${slot}`;
const bakKey = (slot: number): string => `${PREFIX}${slot}.bak`;

export function encode(data: SaveData): string {
  const json = JSON.stringify(data);
  return JSON.stringify({ v: data.version, sum: checksum(json), data: json });
}

export function decode(text: string): SaveData {
  const env = JSON.parse(text) as { v: number; sum: string; data: string };
  if (typeof env.data !== 'string' || checksum(env.data) !== env.sum) throw new Error('Somme de contrôle invalide');
  return migrate(JSON.parse(env.data) as Record<string, unknown>);
}

export interface SlotSummary {
  slot: number;
  playerId: string;
  season: number;
  week: number;
  points: number;
  titles: number;
  level: number;
  updatedAt: number;
  playTime: number;
}

export class SaveStore {
  constructor(private kv: KV) {}

  write(slot: number, data: SaveData): boolean {
    data.updatedAt = Date.now();
    const text = encode(data);
    try {
      const prev = this.kv.getItem(key(slot));
      if (prev) this.kv.setItem(bakKey(slot), prev);
      this.kv.setItem(key(slot), text);
      return true;
    } catch {
      return false;
    }
  }

  read(slot: number): { data: SaveData | null; restored: boolean; error?: string } {
    const main = this.kv.getItem(key(slot));
    if (!main) return { data: null, restored: false };
    try {
      return { data: decode(main), restored: false };
    } catch (e) {
      const bak = this.kv.getItem(bakKey(slot));
      if (bak) {
        try {
          const data = decode(bak);
          this.kv.setItem(key(slot), bak);
          return { data, restored: true };
        } catch {
          /* copie de secours illisible aussi */
        }
      }
      return { data: null, restored: false, error: (e as Error).message };
    }
  }

  remove(slot: number): void {
    this.kv.removeItem(key(slot));
    this.kv.removeItem(bakKey(slot));
  }

  summaries(): (SlotSummary | null)[] {
    const out: (SlotSummary | null)[] = [];
    for (let i = 0; i < SLOT_COUNT; i++) {
      const r = this.read(i);
      if (!r.data) {
        out.push(null);
        continue;
      }
      const c = r.data.career;
      out.push({ slot: i, playerId: c.playerId, season: c.season, week: c.week, points: c.points, titles: c.totals.titles, level: c.level, updatedAt: r.data.updatedAt, playTime: r.data.playTime });
    }
    return out;
  }

  loadSettings(touch = false): Settings {
    try {
      const raw = this.kv.getItem(SETTINGS_KEY);
      return raw ? { ...defaultSettings(touch), ...(JSON.parse(raw) as Partial<Settings>) } : defaultSettings(touch);
    } catch {
      return defaultSettings(touch);
    }
  }

  saveSettings(s: Settings): void {
    try {
      this.kv.setItem(SETTINGS_KEY, JSON.stringify(s));
    } catch {
      /* stockage plein : réglages en mémoire */
    }
  }

  loadProfile(): Profile {
    try {
      const raw = this.kv.getItem(PROFILE_KEY);
      return raw ? { ...defaultProfile(), ...(JSON.parse(raw) as Partial<Profile>) } : defaultProfile();
    } catch {
      return defaultProfile();
    }
  }

  saveProfile(p: Profile): void {
    try {
      this.kv.setItem(PROFILE_KEY, JSON.stringify(p));
    } catch {
      /* ignoré */
    }
  }

  exportSlot(slot: number): string | null {
    return this.kv.getItem(key(slot));
  }

  importSlot(slot: number, text: string): { ok: boolean; error?: string } {
    try {
      const data = decode(text.trim());
      return { ok: this.write(slot, data) };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  }
}

export function newSave(career: CareerState): SaveData {
  const now = Date.now();
  return { version: SAVE_VERSION, createdAt: now, updatedAt: now, playTime: 0, career };
}
