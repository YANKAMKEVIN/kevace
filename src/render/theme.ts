/** Direction artistique « affiche Art déco ensoleillée » : encre chaude, crème, terracotta, sarcelle. */
export const INK = '#2a1d17';
export const CREAM = '#f4ead2';
export const SUN = '#f2b632';
export const CORAL = '#e4572e';
export const TEAL = '#2a8c8c';
export const BALL = '#e6f04a';
export const BALL_DARK = '#a8b52a';

export const SPECIAL_COLORS: Record<string, string> = {
  eclair: '#ffe066',
  flamme: '#ff6a2b',
  mirage: '#5ee0d0',
  vague: '#4fb6ff',
  rebond: '#c77dff',
  feinte: '#ff9ad5',
  seisme: '#ffd23f',
  plume: '#fff3b0',
};

/** Mélange deux couleurs hexadécimales. */
export function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t);
  const g = Math.round(((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t);
  const bl = Math.round((pa & 255) * (1 - t) + (pb & 255) * t);
  return `#${((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1)}`;
}
export const shade = (c: string, t: number): string => (t >= 0 ? mix(c, '#ffffff', t) : mix(c, '#1a120e', -t));
