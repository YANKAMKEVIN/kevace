/** Les huit joueurs jouables du Circuit Soleil, chacun avec un style et un coup signature. */

export type StatKey = 'power' | 'speed' | 'control' | 'spin' | 'serve' | 'touch';
export type Stats = Record<StatKey, number>;
export const STAT_KEYS: readonly StatKey[] = ['power', 'speed', 'control', 'spin', 'serve', 'touch'];
export const STAT_LABELS: Record<StatKey, string> = {
  power: 'Puissance',
  speed: 'Vitesse',
  control: 'Contrôle',
  spin: 'Effets',
  serve: 'Service',
  touch: 'Toucher',
};
/** Valeur maximale d'une statistique (après progression). */
export const STAT_MAX = 10;

export type Style = 'polyvalent' | 'puissance' | 'defense' | 'service-volee' | 'lifteur' | 'toucher' | 'canonnier' | 'magicien';
export const STYLE_LABELS: Record<Style, string> = {
  polyvalent: 'Polyvalent',
  puissance: 'Frappeur de fond',
  defense: 'Contreur rapide',
  'service-volee': 'Service-volée',
  lifteur: 'Lifteur gaucher',
  toucher: 'Artiste du toucher',
  canonnier: 'Canonnier',
  magicien: 'Magicienne des effets',
};

export type SpecialKind = 'eclair' | 'flamme' | 'mirage' | 'vague' | 'rebond' | 'feinte' | 'seisme' | 'plume';
export const SPECIAL_INFO: Record<SpecialKind, { name: string; desc: string }> = {
  eclair: { name: 'Éclair Solaire', desc: 'Une frappe à plat fulgurante, la plus rapide du circuit.' },
  flamme: { name: 'Coup de Flamme', desc: 'Une frappe lourde qui repousse l’adversaire au fond du court.' },
  mirage: { name: 'Mirage', desc: 'La balle s’incurve en plein vol et change de couloir.' },
  vague: { name: 'Vague Rasante', desc: 'Un slice qui fuse au ras du sol après le rebond.' },
  rebond: { name: 'Kick Cyclone', desc: 'Un lift monstrueux qui gicle au-dessus des épaules.' },
  feinte: { name: 'Feuille Morte', desc: 'Semble partir long, puis plonge juste derrière le filet.' },
  seisme: { name: 'Séisme', desc: 'Un boulet de canon : impossible à contrôler, presque impossible à rendre.' },
  plume: { name: 'Plume d’Or', desc: 'Un lob brossé qui file vers la ligne après le rebond.' },
};

export interface PlayerDef {
  id: string;
  name: string;
  short: string;
  origin: string;
  style: Style;
  lefty: boolean;
  stats: Stats;
  special: SpecialKind;
  bio: string;
  /** Couleurs : maillot, short, accent (bandeau/casquette), peau, cheveux. */
  colors: { shirt: string; shorts: string; accent: string; skin: string; hair: string };
  hair: 'court' | 'tresse' | 'bandeau' | 'boucles' | 'bandana' | 'carre' | 'barbe' | 'chignon';
  /** Taille relative (1 = moyenne). */
  height: number;
}

export const PLAYERS: readonly PlayerDef[] = [
  {
    id: 'kev', name: 'Kev Solano', short: 'Kev', origin: 'Port-Soleil', style: 'polyvalent', lefty: false,
    stats: { power: 6, speed: 6, control: 6, spin: 6, serve: 6, touch: 6 }, special: 'eclair',
    bio: 'Le gamin du port, monté sur les courts de terre battue de son quartier. Fait tout bien, et rien ne lui fait peur.',
    colors: { shirt: '#f2b632', shorts: '#f4ead2', accent: '#e4572e', skin: '#c98b5e', hair: '#1d1a1a' }, hair: 'court', height: 1,
  },
  {
    id: 'ines', name: 'Inès Volta', short: 'Inès', origin: 'Valcorte', style: 'puissance', lefty: false,
    stats: { power: 9, speed: 5, control: 5, spin: 6, serve: 7, touch: 4 }, special: 'flamme',
    bio: 'Coup droit le plus lourd du circuit. Elle ne recule jamais d’un centimètre derrière sa ligne.',
    colors: { shirt: '#e4572e', shorts: '#f4ead2', accent: '#f2b632', skin: '#f0c9a6', hair: '#b4361f' }, hair: 'tresse', height: 1.06,
  },
  {
    id: 'taro', name: 'Taro Mizu', short: 'Taro', origin: 'Kaïto', style: 'defense', lefty: false,
    stats: { power: 4, speed: 9, control: 7, spin: 6, serve: 4, touch: 6 }, special: 'mirage',
    bio: 'Il renvoie tout. Ses adversaires disent qu’il est partout à la fois, et il ne dément pas.',
    colors: { shirt: '#1f3a5f', shorts: '#1f3a5f', accent: '#2bb3a3', skin: '#e9c49c', hair: '#141414' }, hair: 'bandeau', height: 0.95,
  },
  {
    id: 'bruna', name: 'Bruna Ferraz', short: 'Bruna', origin: 'Costa Verde', style: 'service-volee', lefty: false,
    stats: { power: 6, speed: 6, control: 5, spin: 4, serve: 8, touch: 8 }, special: 'vague',
    bio: 'Service, filet, point. Elle a appris à volleyer sur la plage avant de tenir une raquette.',
    colors: { shirt: '#2e8b57', shorts: '#f4ead2', accent: '#f4ead2', skin: '#9c6b46', hair: '#2a1c14' }, hair: 'boucles', height: 1.02,
  },
  {
    id: 'lenny', name: 'Lenny Okafor', short: 'Lenny', origin: 'Lagos-sur-Mer', style: 'lifteur', lefty: true,
    stats: { power: 7, speed: 6, control: 6, spin: 9, serve: 6, touch: 4 }, special: 'rebond',
    bio: 'Gaucher, bras de fouet. Ses balles liftées rebondissent si haut qu’on les rate en levant les yeux.',
    colors: { shirt: '#6a3d9a', shorts: '#2b2140', accent: '#f28c28', skin: '#5b3a25', hair: '#121212' }, hair: 'bandana', height: 1.04,
  },
  {
    id: 'mira', name: 'Mira Kowal', short: 'Mira', origin: 'Lindau', style: 'toucher', lefty: false,
    stats: { power: 4, speed: 6, control: 8, spin: 7, serve: 5, touch: 9 }, special: 'feinte',
    bio: 'Amortis, slices, angles impossibles : elle joue aux échecs pendant que les autres frappent.',
    colors: { shirt: '#a48fd1', shorts: '#f4ead2', accent: '#ffffff', skin: '#f3d2b5', hair: '#e9cf7a' }, hair: 'carre', height: 0.97,
  },
  {
    id: 'axel', name: 'Axel Brandt', short: 'Axel', origin: 'Nordhavn', style: 'canonnier', lefty: false,
    stats: { power: 9, speed: 3, control: 4, spin: 5, serve: 10, touch: 5 }, special: 'seisme',
    bio: 'Deux mètres et une barbe de marin. Quand son service passe, personne ne le voit passer.',
    colors: { shirt: '#1b1b1f', shorts: '#1b1b1f', accent: '#d4a72c', skin: '#eac2a0', hair: '#8a5a2b' }, hair: 'barbe', height: 1.14,
  },
  {
    id: 'zelie', name: 'Zélie Marchand', short: 'Zélie', origin: 'Belle-Rive', style: 'magicien', lefty: false,
    stats: { power: 5, speed: 7, control: 6, spin: 8, serve: 5, touch: 8 }, special: 'plume',
    bio: 'Lobs brossés, balles qui tournent à l’envers : elle transforme chaque échange en tour de magie.',
    colors: { shirt: '#7fd1b9', shorts: '#f4ead2', accent: '#f27ba6', skin: '#f1c8a8', hair: '#f27ba6' }, hair: 'chignon', height: 0.96,
  },
];

export function playerById(id: string): PlayerDef {
  const p = PLAYERS.find((q) => q.id === id);
  if (!p) throw new Error(`Joueur inconnu : ${id}`);
  return p;
}

/** Note globale (moyenne des statistiques, sur 100). */
export function overall(s: Stats): number {
  return Math.round((STAT_KEYS.reduce((a, k) => a + s[k], 0) / STAT_KEYS.length) * 10);
}
