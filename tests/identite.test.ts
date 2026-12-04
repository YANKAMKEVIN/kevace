import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { VERBE, titleMenu } from '../src/game/accueil';
import { plaque, volet } from '../src/ui/identite/volet';
import { affiche, tableauMenu } from '../src/ui/identite/affiche';
import { ligneTableau, valeurs, type LigneTableau } from '../src/ui/identite/tableau';
import { ECHANGE, ECHANGE_FIGE, PERIODE_MS, etapeSuivante, lancerEchange, plaquesQuiTournent } from '../src/ui/identite/mouvement';

/**
 * Identité « affiche de tournoi des années 30 » : le menu est un tableau de score à volets.
 * Ces tests tiennent les cinq choix (matière, lettrage, bouton, verbe, mouvement) et
 * l'absence des composants génériques que la refonte a retirés.
 */
const lire = (f: string): string => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
const FEUILLES = ['ui/styles.css', 'ui/identite/lettrage.css', 'ui/identite/affiche.css', 'ui/identite/volet.css', 'ui/identite/tableau.css'];
const css = FEUILLES.map(lire).join('\n');
const sansCommentaires = css.replace(/\/\*[\s\S]*?\*\//g, '');
/** Le corps de la première règle dont le sélecteur est exactement `sel`. */
const regle = (sel: string): string => {
  const m = sansCommentaires.match(new RegExp(`(?:^|[}\\n])\\s*${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`));
  if (!m) throw new Error(`règle introuvable : ${sel}`);
  return m[1]!;
};
const reduit = [...sansCommentaires.matchAll(/@media \(prefers-reduced-motion: reduce\) \{((?:[^{}]*\{[^}]*\})*)\s*\}/g)].map((m) => m[1]).join('\n');

describe('vocabulaire : sur ce court, on sert', () => {
  it('le verbe du jeu est « Servir », et plus aucun bouton ne dit « Jouer »', () => {
    expect(VERBE).toBe('Servir');
    expect(titleMenu(false, false).primary.label).toBe('Servir');
    for (const f of ['ui/screens/title.ts', 'ui/screens/quick.ts', 'ui/screens/result.ts', 'ui/screens/career.ts', 'ui/screens/tournament.ts', 'game/accueil.ts', 'game/matchRunner.ts'])
      expect(lire(f), f).not.toMatch(/>\s*(Re)?[Jj]ouer\s*</);
    expect(lire('ui/screens/quick.ts')).toContain('data-testid="play-quick">${VERBE}</button>');
  });
  it('les entrées du menu : un grand volet, puis les autres modes dans l’ordre', () => {
    const m = titleMenu(false, false);
    expect(m.secondary.map((e) => e.label)).toEqual(['Carrière', 'Match rapide', 'Deux joueurs', 'Défis', 'Aide', 'Options']);
    const html = tableauMenu(m);
    expect(html.match(/<button /g)).toHaveLength(7);
    expect(html.match(/class="btn primary/g)).toHaveLength(1);
    expect(html).toContain('data-testid="play">Servir</button>');
    for (const e of m.secondary) expect(html).toContain(`data-act="${e.act}" data-testid="${e.testid}">${e.label}</button>`);
    expect(html).toContain('<nav class="menu" aria-label="Autres modes">');
  });
  it('un libellé long (« Reprendre la carrière ») passe en corps réduit plutôt que de déborder', () => {
    expect(tableauMenu(titleMenu(true, true))).toContain('class="btn primary big play long"');
    expect(tableauMenu(titleMenu(false, false))).not.toContain(' long"');
    expect(regle('.title-cta .btn.play.long')).toMatch(/font-size: 1\.25rem/);
  });
});

describe('bouton : le volet du tableau de score', () => {
  it('un volet est un vrai bouton, nommé, atteignable au clavier', () => {
    const b = volet({ act: 'quick', label: 'Match rapide', testid: 'quick', cls: 'glass' });
    expect(b).toBe('<button type="button" class="btn glass" data-act="quick" data-testid="quick">Match rapide</button>');
    expect(volet({ act: 'x', label: '❚❚', aria: 'Pause' })).toContain('aria-label="Pause"');
    expect(volet({ act: 'x', label: 'Non', disabled: true })).toMatch(/ disabled>/);
    expect(volet({ act: 'x', label: '<b>&' })).toContain('&lt;b&gt;&amp;');
    expect(volet({ act: 'x', label: 'a' })).not.toMatch(/tabindex|role=/);
  });
  it('cibles tactiles d’au moins 48 px sur tous les volets', () => {
    for (const sel of ['.btn', '.btn.small', '.seg button, .tabs button']) expect(regle(sel), sel).toMatch(/min-height: (48|5\d|6\d)px/);
    expect(regle('.btn.big')).toMatch(/min-height: 56px/);
    expect(regle('.title-cta .btn.play')).toMatch(/min-height: 60px/);
    expect(regle('.menu .btn')).toMatch(/min-height: clamp\(48px/);
    expect(regle('.switch')).toMatch(/height: 48px/);
    expect(regle('.pause-btn')).toMatch(/width: 3rem; height: 3rem/);
  });
  it('focus clavier visible : un contour bleu doublé de crème, lisible sur le papier comme sur le bois', () => {
    const f = regle(':where(button, summary, input, [tabindex]):focus-visible');
    expect(f).toMatch(/outline: 3px solid var\(--deep\)/);
    expect(f).toMatch(/box-shadow: 0 0 0 3px var\(--cream\)/);
    expect(sansCommentaires).not.toMatch(/outline:\s*(none|0)\b/);
  });
  it('le volet enfoncé bascule sur son bord haut (transform seulement)', () => {
    expect(regle('.btn')).toMatch(/transform-origin: 50% 0/);
    expect(regle('.btn:active')).toMatch(/rotateX\(-24deg\)/);
  });
  it('l’état choisi ne tient pas à la seule couleur : coche sur la plaque retournée', () => {
    expect(regle('.seg button.on::before')).toContain("content: '✓ '");
    expect(regle('.venue.on::after')).toContain("content: '✓'");
    expect(regle('.tag::before')).toContain("content: '✓ '");
  });
});

describe('matière et lettrage', () => {
  it('Limelight embarquée : latin et latin étendu, woff2 seulement, licence OFL à côté', () => {
    const faces = lire('ui/identite/lettrage.css').match(/@font-face \{[^}]*\}/g)!;
    expect(faces).toHaveLength(2);
    for (const f of faces) {
      expect(f).toContain("font-family: 'Limelight'");
      const urls = [...f.matchAll(/url\('([^']+)'\)/g)].map((m) => m[1]!);
      expect(urls).toHaveLength(1);
      expect(urls[0]).toMatch(/^\.\.\/\.\.\/assets\/fonts\/limelight-latin(-ext)?-400-normal\.woff2$/);
      expect(existsSync(new URL(`../src/ui/identite/${urls[0]}`, import.meta.url))).toBe(true);
    }
    expect(readdirSync(new URL('../src/assets/fonts', import.meta.url)).sort()).toEqual(['LICENCE-Limelight-OFL.txt', 'limelight-latin-400-normal.woff2', 'limelight-latin-ext-400-normal.woff2']);
    expect(lire('assets/fonts/LICENCE-Limelight-OFL.txt')).toContain('SIL Open Font License, Version 1.1');
    expect(css + readFileSync('index.html', 'utf8')).not.toMatch(/fonts\.(googleapis|gstatic)/);
  });
  it('les titres sont en Limelight, sans faux gras ni fausse italique', () => {
    expect(css).toMatch(/--display: 'Limelight'/);
    expect(regle('h1, h2')).toMatch(/font-family: var\(--display\); font-weight: 400/);
    for (const r of sansCommentaires.match(/[^{}]+\{[^}]*font-family: var\(--display\)[^}]*\}/g)!) {
      expect(r, r.slice(0, 40)).not.toMatch(/font-weight: (?!400)\d|font-style: italic/);
    }
  });
  it('la palette de l’affiche : terre battue, crème, vert gazon, bleu', () => {
    expect(css).toMatch(/--terra: #c8553d;/);
    expect(css).toMatch(/--cream: #f6efe0;/);
    expect(css).toMatch(/--teal: #2e6b4f;/);
    expect(css).toMatch(/--deep: #2a6f97;/);
  });
  it('papier lithographié et bois peint, sans image ajoutée', () => {
    expect(css).toMatch(/--grain: url\("data:image\/svg\+xml,/);
    expect(css).toMatch(/--bois: repeating-linear-gradient\(/);
    expect(regle('.board, .meter, .pause-menu .card, .guide-tip, .toast')).toContain('background-image: var(--bois)');
  });
  it('les lignes du court font la grille de l’affiche : couloirs, ligne de fond, carrés de service', () => {
    expect(regle('.affiche')).toMatch(/border-inline: 2px solid var\(--terra\)/);
    expect(regle('.affiche::before')).toMatch(/border-inline: 2px solid var\(--terra\)/);
    expect(regle('.affiche-tete')).toMatch(/border-bottom: 3px solid var\(--terra\)/);
    expect(regle('.affiche-carres li + li')).toMatch(/border-left: 2px solid var\(--terra\)/);
    const html = affiche({ art: 'a.webp', joueurs: 8, courts: 7, tournois: 9 });
    expect(html).toContain("background-image:url('a.webp')");
    expect(html).not.toContain('<canvas');
    expect(html).toContain('<li><b>8</b><span>joueurs</span></li><li><b>7</b><span>courts</span></li><li><b>9</b><span>tournois</span></li>');
    expect(affiche({ art: null, joueurs: 8, courts: 7, tournois: 9 })).toContain('<canvas class="attract" aria-hidden="true"></canvas>');
  });
  it('les composants génériques sont partis : ni pastille, ni carte arrondie, ni bouton doré, ni titre centré', () => {
    expect(sansCommentaires).not.toMatch(/border-radius: (999px|1\dpx|2\dpx)/);
    expect(sansCommentaires).not.toMatch(/\.btn\.primary \{[^}]*var\(--sun\)/);
    expect(regle('.logo')).toMatch(/text-align: left/);
    expect(regle('.meter')).not.toMatch(/rgba\(42, ?29, ?23/);
    expect(regle('.guide-tip')).not.toMatch(/var\(--(paper|cream)\)/);
  });
});

describe('HUD : le tableau de score à volets', () => {
  const kev: LigneTableau = { nom: 'Kev', couleur: '#f2b632', service: true, sets: [{ jeux: 6, gagne: true }], jeux: 2, points: '30' };
  it('une plaque par chiffre : sets joués, jeux, points', () => {
    const html = ligneTableau(kev, null);
    expect(html.match(/class="plaque/g)).toHaveLength(3);
    expect(html).toContain('<span class="plaque set won">6</span><span class="plaque games">2</span><span class="plaque pts">30</span>');
    expect(html).toContain('class="row serving"');
    expect(html).toContain('aria-label="Kev, au service : 6 2 jeux, 30"');
    expect(html).not.toContain('bascule');
  });
  it('seules les plaques dont la valeur change basculent', () => {
    const apres = { ...kev, points: '40' };
    const html = ligneTableau(apres, valeurs(kev));
    expect(html.match(/bascule/g)).toHaveLength(1);
    expect(html).toContain('<span class="plaque pts bascule">40</span>');
    expect(ligneTableau(kev, valeurs(kev))).not.toContain('bascule');
  });
  it('un set de plus décale les colonnes : les plaques se remettent toutes en place', () => {
    const set2: LigneTableau = { ...kev, sets: [...kev.sets, { jeux: 4, gagne: false }], jeux: 0, points: '0' };
    expect(ligneTableau(set2, valeurs(kev)).match(/bascule/g)).toHaveLength(4);
    expect(valeurs(set2)).toEqual(['6', '4', '0', '0']);
  });
  it('le nom et les valeurs sont échappés', () => {
    expect(ligneTableau({ ...kev, nom: '<i>' }, null)).toContain('&lt;i&gt;');
    expect(plaque('<', 'x', true)).toBe('<span class="plaque x bascule">&lt;</span>');
  });
  it('le tableau, la pause et le dialogue gardent leurs noms accessibles', () => {
    const hud = lire('ui/hud.ts');
    expect(hud).toContain('data-testid="scoreboard" role="table" aria-label="Tableau de score"');
    expect(hud).toContain('data-testid="pause" aria-label="Pause"');
    expect(lire('game/matchRunner.ts')).toContain('role="dialog" aria-modal="true" aria-label="Pause"');
    const touch = lire('input/touch.ts');
    for (const n of ['Lob', 'Slice', 'Frappe', 'Coup signature']) expect(touch).toContain(`aria-label="${n}"`);
  });
});

describe('mouvement signature : le tableau de l’accueil joue un jeu tout seul', () => {
  it('le jeu de démonstration avance d’une plaque à la fois, puis recommence', () => {
    expect(ECHANGE[0]).toEqual(['0', '0']);
    expect(ECHANGE.at(-1)![0]).toBe('Jeu');
    for (let i = 0; i < ECHANGE.length - 1; i++) expect(plaquesQuiTournent(i), `étape ${i}`).toBe(1);
    expect(etapeSuivante(ECHANGE.length - 1)).toBe(0);
    expect(PERIODE_MS).toBeGreaterThanOrEqual(1500);
  });
  it('en mouvement réduit, aucune minuterie : le tableau reste figé sur la balle de jeu', () => {
    const plaques = [{ textContent: '0' }, { textContent: '0' }];
    const hote = { dataset: {} as Record<string, string>, isConnected: true, querySelectorAll: () => plaques };
    const avant = globalThis.setInterval;
    let minuteries = 0;
    globalThis.setInterval = (() => { minuteries++; return 0; }) as unknown as typeof setInterval;
    try {
      lancerEchange(hote as unknown as HTMLElement, true)();
    } finally {
      globalThis.setInterval = avant;
    }
    expect(minuteries).toBe(0);
    expect(hote.dataset.mouvement).toBe('fige');
    expect(plaques.map((p) => p.textContent)).toEqual([...ECHANGE_FIGE]);
  });
  it('le CSS coupe la bascule des plaques, celle des volets et les pouls sous prefers-reduced-motion', () => {
    expect(regle('.plaque.bascule, .bascule > .plaque')).toMatch(/animation: volet-bascule/);
    expect(sansCommentaires).toMatch(/@keyframes volet-bascule \{ from \{ transform: [^}]*rotateX\(-92deg\)/);
    expect(reduit).toMatch(/\.plaque\.bascule, \.bascule > \.plaque \{ animation: none; \}/);
    expect(reduit).toMatch(/\.btn, \.btn:active[^{]*\{ transform: none; transition: none; \}/);
    expect(reduit).toMatch(/\.meter\.full::after, \.shot\.soleil\.ready::after \{ animation: none; \}/);
    expect(reduit).toMatch(/\* \{ animation: none !important; transition: none !important; \}/);
  });
  it('les animations d’habillage ne touchent que transform et opacity', () => {
    for (const k of ['volet-bascule', 'pouls', 'pop-in', 'intro-rise', 'guide-tap']) {
      const corps = sansCommentaires.match(new RegExp(`@keyframes ${k} \\{((?:[^{}]*\\{[^}]*\\})*)`))![1]!;
      const props = [...corps.matchAll(/([a-z-]+):/g)].map((m) => m[1]);
      expect(props.every((p) => p === 'transform' || p === 'opacity'), `${k} : ${props.join(', ')}`).toBe(true);
    }
    expect(sansCommentaires).not.toMatch(/@keyframes glow/);
  });
});
