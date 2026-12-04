import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type Deficiency, type Rgb, contrast, deltaE, hex, simulate } from './support/vision';
import { CORAL, SUN } from '../src/render/theme';

/** Toutes les feuilles de style du jeu : la base, puis l'habillage rangé par composant dans ui/identite/. */
const css = ['styles.css', 'identite/lettrage.css', 'identite/affiche.css', 'identite/volet.css', 'identite/tableau.css'].map((f) => readFileSync(new URL(`../src/ui/${f}`, import.meta.url), 'utf8')).join('\n');
const token = (name: string): Rgb => {
  const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`jeton introuvable : ${name}`);
  return hex(m[1]!);
};
/** Une couleur de fond codée en dur dans une règle CSS (ex. « .shot.slice »). */
const bgOf = (sel: string): Rgb => {
  const m = css.match(new RegExp(`${sel.replace(/\./g, '\\.')} \\{[^}]*background: (#[0-9a-fA-F]{6}|var\\(--([a-z-]+)\\))`));
  if (!m) throw new Error(`fond introuvable : ${sel}`);
  return m[2] ? token(m[2]) : hex(m[1]!);
};
const PAPERS: Rgb[] = [token('paper'), token('cream'), token('feuille')];
const CVDS: Deficiency[] = ['protanopie', 'deutéranopie', 'tritanopie'];

describe('palette : lisibilité', () => {
  it('textes bruns sur papier crème à 4,5:1 au moins (jamais noir sur blanc)', () => {
    for (const bg of PAPERS) for (const fg of ['ink', 'ink2', 'muted', 'terra-ink', 'coral-ink']) expect(contrast(token(fg), bg), `${fg}`).toBeGreaterThanOrEqual(4.5);
    expect(css).not.toMatch(/--paper:\s*#fff(fff)?\b/i);
    expect(css).not.toMatch(/--ink:\s*#000(000)?\b/i);
  });
  it('volets et tableau : crème sur la terre battue, sur le vert gazon et sur le bleu, encre sur la plaque crème', () => {
    for (const fond of ['terra-ink', 'teal', 'deep']) expect(contrast(token('cream'), token(fond)), fond).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('ink'), token('cream'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('ink'), hex('#e6dcc4'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('ink2'), hex('#d5cab0'))).toBeGreaterThanOrEqual(4.5);
  });
  it('boutons : texte d’encre sur le soleil, crème sur l’encre et sur le corail foncé', () => {
    expect(contrast(token('ink'), token('sun'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('cream'), token('ink'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('cream'), token('coral-ink'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(hex('#ffffff'), token('coral-ink'))).toBeGreaterThanOrEqual(4.5);
    // Coup signature pas encore prêt : plus de demi-transparence, un texte lisible.
    expect(contrast(token('cream'), hex('#6b5a4c'))).toBeGreaterThanOrEqual(4.5);
    for (const s of ['.shot.lift', '.shot.slice', '.shot.lob']) expect(contrast(token('ink'), bgOf(s)), s).toBeGreaterThanOrEqual(4.5);
  });
  it('plus aucun texte estompé par opacité sur le bouton du coup signature', () => {
    expect(css).not.toMatch(/\.shot\.soleil \{[^}]*opacity/);
  });
});

describe('palette : daltonisme', () => {
  it('les trois boutons de frappe restent distincts dans chaque simulation (ΔE ≥ 10)', () => {
    const shots = ['.shot.lift', '.shot.slice', '.shot.lob'].map(bgOf);
    for (const d of CVDS)
      for (let i = 0; i < shots.length; i++)
        for (let j = i + 1; j < shots.length; j++) expect(deltaE(simulate(shots[i]!, d), simulate(shots[j]!, d)), `${i}/${j} en ${d}`).toBeGreaterThanOrEqual(10);
  });
  it('« Parfait ! » (soleil) et « Out » (corail) ne se confondent pas (ΔE ≥ 10)', () => {
    for (const d of CVDS) expect(deltaE(simulate(hex(SUN), d), simulate(hex(CORAL), d)), d).toBeGreaterThanOrEqual(10);
  });
  it('coup signature prêt ou non : couleur, mais aussi bord plein ou pointillé', () => {
    for (const d of CVDS) expect(deltaE(simulate(hex('#6b5a4c'), d), simulate(token('coral-ink'), d)), d).toBeGreaterThanOrEqual(10);
    expect(css).toMatch(/\.shot\.soleil \{[^}]*border-style: dashed/);
    expect(css).toMatch(/\.shot\.soleil\.ready \{[^}]*border-style: solid/);
  });
  it('jamais la couleur seule : étoiles pleines ou creuses, coche sur l’interrupteur, le vainqueur et le joueur choisi', () => {
    const dom = readFileSync(new URL('../src/ui/dom.ts', import.meta.url), 'utf8');
    expect(dom).toContain("i < n ? '★' : '☆'");
    expect(css).toMatch(/\.switch\.on i::after \{ content: '✓'; \}/);
    expect(css).toMatch(/\.m span\.win::after \{ content: ' ✓'; \}/);
    expect(css).toMatch(/\.m span\.you::before \{ content: '▸ '; \}/);
    expect(css).toMatch(/\.card-p\.on::after \{ content: '✓';/);
  });
});
