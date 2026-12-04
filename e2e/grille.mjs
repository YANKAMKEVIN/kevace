/* global innerHeight, innerWidth, MutationObserver, localStorage */
/**
 * Grille « top 10 mobile » dans le vrai navigateur, sur un téléphone debout (412 × 915, puis
 * 360 × 640) : un seul gros bouton à l'accueil, à 72-79 % de la hauteur ; un seul toucher avant
 * de jouer (le grand volet « Servir ») ; main fantôme sur le bouton Frappe, qu'on touche à travers elle ; premier coup en
 * moins de 10 s, puis la main disparaît pour de bon ; bilan en file avec la suite en dernier ;
 * textes à 4,5:1 au moins et cibles d'au moins 44 px.
 * Usage : npm run build && node e2e/grille.mjs   (BASE_URL pour viser un serveur déjà lancé)
 */
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, existsSync } from 'node:fs';

const OUT = 'e2e/out';
mkdirSync(OUT, { recursive: true });
const PORT = Number(process.env.GRILLE_PORT ?? 4181);
const BASE = process.env.BASE_URL ?? `http://localhost:${PORT}/`;
let server = null;
let failures = 0;
const log = (...a) => console.log('[grille]', ...a);
function check(ok, msg) {
  console.log(`${ok ? '  ✓' : '  ✗'} ${msg}`);
  if (!ok) failures++;
  return ok;
}

async function startServer() {
  if (process.env.BASE_URL) return;
  server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(BASE)).ok) return;
    } catch {
      /* attente */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('serveur de prévisualisation injoignable');
}

/** Contraste WCAG, alpha composé sur les fonds des ancêtres (fond inconnu : le pire, blanc ou encre). */
function contrastOf(el) {
  const parse = (s) => {
    const m = s.match(/[\d.]+/g);
    return m ? [+m[0], +m[1], +m[2], m[3] === undefined ? 1 : +m[3]] : null;
  };
  const over = (top, bot) => [0, 1, 2].map((k) => top[k] * top[3] + bot[k] * (1 - top[3]));
  const lum = (c) => {
    const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  };
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  const layers = [];
  let opaque = false;
  for (let n = el; n; n = n.parentElement) {
    // Derrière le match et dans le cadre de l'affiche, il y a une image : fond inconnu.
    // (L'accueil lui-même est une feuille de papier opaque : son fond est connu.)
    if (n.matches('.affiche-image, .match-screen')) break;
    const c = parse(getComputedStyle(n).backgroundColor);
    if (c && c[3] > 0) {
      layers.push(c);
      if (c[3] >= 1) {
        opaque = true;
        break;
      }
    }
  }
  let alpha = 1;
  for (let n = el; n; n = n.parentElement) alpha *= +getComputedStyle(n).opacity;
  const fg = parse(getComputedStyle(el).color);
  const worst = (base) => {
    let bg = base;
    for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg);
    return ratio(over([fg[0], fg[1], fg[2], fg[3] * alpha], bg), bg);
  };
  return opaque ? worst([0, 0, 0]) : Math.min(worst([255, 255, 255]), worst([42, 29, 23]));
}

async function texts(page, scope) {
  return page.evaluate(
    ([sel, fn]) => {
      const contrastOf = new Function(`return (${fn})`)();
      const out = [];
      for (const e of document.querySelectorAll(`${sel} *`)) {
        if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
        if (!e.getClientRects().length || getComputedStyle(e).visibility === 'hidden') continue;
        out.push([e.textContent.trim().slice(0, 30), contrastOf(e)]);
      }
      return out;
    },
    [scope, contrastOf.toString()],
  );
}

async function smallTargets(page, scope) {
  return page.evaluate((sel) => [...document.querySelectorAll(`${sel} button, ${sel} summary, ${sel} input`)].map((b) => [b.textContent.trim().slice(0, 20) || b.getAttribute('aria-label') || b.className, b.getBoundingClientRect()]).filter(([, r]) => r.width && (r.width < 44 || r.height < 44)).map(([n, r]) => `${n} ${Math.round(r.width)}×${Math.round(r.height)}`), scope);
}

async function titleChecks(page, label) {
  const h = page.viewportSize().height;
  const b = await page.locator('.title-cta .btn.primary').boundingBox();
  const centre = ((b.y + b.height / 2) / h) * 100;
  check(b.width >= 240 && b.height >= 52, `${label} : bouton principal ${Math.round(b.width)} × ${Math.round(b.height)} px (au moins 240 × 52)`);
  check(centre >= 72 && centre <= 79, `${label} : bouton principal centré à ${centre.toFixed(1)} % de la hauteur (72 à 79 %)`);
  check((await page.locator('.title-screen .btn.primary').count()) === 1, `${label} : une seule couleur d'action à l'accueil`);
  const small = await smallTargets(page, '.title-screen');
  check(small.length === 0, `${label} : boutons de l'accueil d'au moins 44 px ${small.join(', ')}`);
  const inside = await page.evaluate(() => [...document.querySelectorAll('.title-screen button')].every((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }));
  check(inside, `${label} : tous les boutons de l'accueil tiennent dans l'écran`);
  const low = (await texts(page, '.title-screen button')).filter(([, c]) => c < 4.5);
  check(low.length === 0, `${label} : textes des boutons de l'accueil à 4,5:1 au moins ${low.map(([t, c]) => `${t} ${c.toFixed(2)}`).join(', ')}`);
}

/** Identité « tableau de score à volets » : cibles de 48 px, focus visible, lettrage chargé. */
async function identityChecks(page, label) {
  const petits = await page.evaluate(() => [...document.querySelectorAll('.title-screen button')].map((b) => [b.textContent.trim(), b.getBoundingClientRect()]).filter(([, r]) => r.width < 48 || r.height < 48).map(([n, r]) => `${n} ${Math.round(r.width)}×${Math.round(r.height)}`));
  check(petits.length === 0, `${label} : volets de l'accueil d'au moins 48 px ${petits.join(', ')}`);
  check(await page.evaluate(async () => { await document.fonts.ready; return document.fonts.check('32px Limelight') && getComputedStyle(document.querySelector('.logo h1')).fontFamily.includes('Limelight'); }), `${label} : titre en Limelight, police embarquée chargée`);
  await page.keyboard.press('Tab');
  const focus = await page.evaluate(() => { const e = document.activeElement; const c = getComputedStyle(e); return [e.matches('.title-cta .btn.primary'), c.outlineStyle, parseFloat(c.outlineWidth)]; });
  check(focus[0] === true && focus[1] === 'solid' && focus[2] >= 3, `${label} : le clavier arrive d'abord sur le grand volet, contour de focus visible (${focus.join(' ')})`);
  await page.evaluate(() => document.activeElement.blur());
  const roles = await page.evaluate(() => [...document.querySelectorAll('.title-screen button')].every((b) => b.type === 'button' && b.textContent.trim().length > 0));
  check(roles && (await page.locator('nav.menu[aria-label]').count()) === 1, `${label} : chaque volet est un vrai bouton nommé, le menu est une navigation nommée`);
}

/** Les deux plaques du tableau de l'accueil, et si l'une d'elles est en train de basculer. */
const echange = (page) => page.evaluate(() => { const e = document.querySelector('[data-testid=echange]'); return { etat: e.dataset.mouvement, texte: [...e.querySelectorAll('.plaque')].map((p) => p.textContent).join(' '), anim: [...e.querySelectorAll('.plaque')].map((p) => getComputedStyle(p).animationName).join(' ') }; });

async function phone(browser) {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'no-preference' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/favicon|speechSynthesis/i.test(m.text()) && errors.push(m.text()));
  const t0 = Date.now();
  await page.goto(BASE);
  await page.waitForFunction(() => document.body.dataset.screen === 'title');
  await page.waitForTimeout(400);
  check((await page.locator('[data-testid=play]').textContent()).trim() === 'Servir', 'nouveau joueur : le grand volet dit « Servir » (le verbe du court, plus « Jouer »)');
  await titleChecks(page, '412 × 915');
  await page.screenshot({ path: `${OUT}/grille_1_accueil.png` });

  // Un seul toucher avant de jouer : « Servir » ouvre directement le court.
  const screens = [];
  await page.exposeFunction('__screen', (s) => screens.push(s));
  await page.evaluate(() => new MutationObserver(() => window.__screen(document.body.dataset.screen)).observe(document.body, { attributes: true, attributeFilter: ['data-screen'] }));
  let touches = 0;
  const pb = await page.locator('[data-testid=play]').boundingBox();
  await page.touchscreen.tap(pb.x + pb.width / 2, pb.y + pb.height / 2);
  touches++;
  await page.waitForFunction(() => document.body.dataset.screen === 'match');
  check(screens.join(' ') === 'match', `écrans traversés avant le court : ${screens.join(' → ') || 'aucun'} (1 au plus)`);

  // L'entrée sur le court (2,6 s) se termine seule ; on attend aussi la fin de ses fondus.
  await page.waitForFunction(() => window.__kevace.app.runner && !window.__kevace.app.runner.inIntro, null, { timeout: 15000 });
  await page.waitForSelector('[data-testid=guide-hand]', { state: 'visible', timeout: 5000 });
  await page.waitForTimeout(700);
  check(await page.evaluate(() => window.__kevace.app.runner.guiding), 'la main fantôme est montrée au premier match');
  check(await page.locator('[data-testid=guide]').evaluate((e) => getComputedStyle(e).pointerEvents === 'none' && getComputedStyle(document.querySelector('.guide-veil')).pointerEvents === 'none'), 'ni la main ni le voile ne prennent les touchers');
  const lift = await page.locator('[data-testid=touch-lift]').boundingBox();
  const hand = await page.locator('[data-testid=guide-hand]').boundingBox();
  const cx = lift.x + lift.width / 2;
  const cy = lift.y + lift.height / 2;
  check(hand.x < lift.x + lift.width && hand.x + hand.width > lift.x && hand.y < lift.y + lift.height && hand.y + hand.height > lift.y, 'la main est posée sur le bouton Frappe');
  check(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('[data-testid=touch-lift]') !== null, [cx, cy]), 'sous la main, le toucher arrive au bouton Frappe');
  const lit = await page.evaluate(() => [getComputedStyle(document.querySelector('.shot.lift')).filter, getComputedStyle(document.querySelector('.shot.slice')).filter, getComputedStyle(document.querySelector('.guide-veil')).backgroundColor]);
  check(lit[0] === 'none' && lit[1].includes('brightness') && lit[2] !== 'rgba(0, 0, 0, 0)', 'Frappe éclairé, le reste assombri');
  const tip = await texts(page, '[data-testid=guide]');
  check(tip.length > 0 && tip.every(([, c]) => c >= 4.5), `consigne lisible (${tip.map(([, c]) => c.toFixed(1)).join(', ')}:1)`);
  const smallMatch = await smallTargets(page, '.match-screen .touch');
  check(smallMatch.length === 0 && (await smallTargets(page, '.hud')).length === 0, `commandes du match d'au moins 44 px ${smallMatch.join(', ')}`);
  await page.screenshot({ path: `${OUT}/grille_2_main.png` });

  // Premier geste à travers la main : lancer, puis frapper au sommet du lancer.
  const phase = () => page.evaluate(() => window.__kevace.match().phase);
  for (let i = 0; i < 12 && (await page.evaluate(() => window.__kevace.app.runner.guiding)); i++) {
    const before = await phase();
    await page.touchscreen.tap(cx, cy);
    await page.waitForTimeout(before === 'serve' ? 420 : 300);
    if (i === 0) check((await phase()) !== 'serve', `le toucher à travers la main lance la balle (${before} → ${await phase()})`);
  }
  const t1 = (Date.now() - t0) / 1000;
  check(!(await page.evaluate(() => window.__kevace.app.runner.guiding)), 'après le premier coup, la main a disparu');
  check(t1 < 10, `premier coup en ${t1.toFixed(1)} s depuis l'ouverture (moins de 10 s)`);
  check(touches === 1, `touchers avant le premier geste : ${touches} (2 au plus)`);
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('kevace.profile') ?? '{}').seenTutorial === true), 'premier geste retenu dans le profil sauvegardé');
  await page.waitForTimeout(1500);
  check((await page.locator('[data-testid=guide-hand]').count()) === 0, 'la main ne revient pas pendant le match');

  // Bilan : titre, phrase de performance, suite en dernier, éléments en file toutes les 300 ms.
  await page.evaluate(() => window.__kevace.setAuto(true, 40));
  await page.waitForFunction(() => document.body.dataset.screen === 'result', null, { timeout: 180000 });
  const delays = await page.locator('.result-card .pop').evaluateAll((els) => els.map((e) => [e.querySelector('[data-testid]')?.dataset.testid ?? '', parseFloat(getComputedStyle(e).animationDelay)]));
  check(delays.every(([, d], i) => Math.abs(d - i * 0.3) < 0.01), `éléments du bilan en file : ${delays.map(([, d]) => `${d}s`).join(' ')}`);
  check(delays.at(-1)[0] === 'next-reward', 'la prochaine étape arrive en dernier');
  await page.waitForTimeout(delays.length * 300 + 600);
  const card = await page.evaluate(() => ({ title: document.querySelector('[data-testid=result-title]').textContent.trim(), perf: document.querySelector('[data-testid=performance]').textContent.trim(), next: document.querySelector('[data-testid=next-reward]').textContent.trim() }));
  log(`bilan : « ${card.title} » · ${card.perf} · ${card.next}`);
  check(card.perf.length > 10 && /Carrière/.test(card.next), 'phrase de performance et étape suivante (la Carrière) affichées');
  const again = await page.locator('[data-testid=again]').boundingBox();
  check(again.y + again.height <= 915 && again.height >= 44 && again.width >= 44, `« Revanche » en un toucher, visible sans défiler (bas à ${Math.round(again.y + again.height)} px)`);
  const lowRes = (await texts(page, '.result-card')).filter(([, c]) => c < 4.5);
  check(lowRes.length === 0, `textes du bilan à 4,5:1 au moins ${lowRes.map(([t, c]) => `${t} ${c.toFixed(2)}`).join(', ')}`);
  const smallRes = await smallTargets(page, '.result-screen');
  check(smallRes.length === 0, `boutons du bilan d'au moins 44 px ${smallRes.join(', ')}`);
  await page.screenshot({ path: `${OUT}/grille_3_bilan.png` });

  // De retour : plus de main, et l'accueil propose la Carrière.
  await page.goto(BASE);
  await page.waitForFunction(() => document.body.dataset.screen === 'title');
  check((await page.locator('.title-cta .btn.primary').getAttribute('data-testid')) === 'career', 'joueur déjà guidé : le bouton principal mène à la Carrière');
  await identityChecks(page, '412 × 915');
  // Mouvement signature : au repos, le tableau de l'accueil joue un jeu tout seul, plaque après plaque.
  const m0 = await echange(page);
  await page.waitForFunction((t) => [...document.querySelectorAll('[data-testid=echange] .plaque')].map((p) => p.textContent).join(' ') !== t, m0.texte, { timeout: 6000 }).catch(() => {});
  const m1 = await echange(page);
  check(m0.etat === 'actif' && m1.texte !== m0.texte && m1.anim.includes('volet-bascule'), `mouvement signature : une plaque bascule au repos (${m0.texte} → ${m1.texte})`);
  const low = (await texts(page, '.tableau-menu')).concat(await texts(page, '.affiche')).filter(([, c]) => c < 4.5);
  check(low.length === 0, `textes de l'affiche et du tableau à 4,5:1 au moins ${low.map(([t, c]) => `${t} ${c.toFixed(2)}`).join(', ')}`);
  await page.locator('[data-testid=quick]').click();
  await page.locator('[data-testid=play-quick]').click();
  await page.waitForFunction(() => window.__kevace.app.runner && !window.__kevace.app.runner.inIntro, null, { timeout: 15000 });
  await page.waitForTimeout(600);
  check((await page.locator('[data-testid=guide]').count()) === 0, 'au match suivant, plus de main fantôme');
  check(errors.length === 0, `aucune erreur dans la page ${errors.join(' | ')}`);
  await ctx.close();
}

async function smallPhone(browser) {
  // Petit téléphone, et mouvement réduit demandé par le système.
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto(BASE);
  await page.waitForFunction(() => document.body.dataset.screen === 'title');
  await page.waitForTimeout(400);
  await titleChecks(page, '360 × 640');
  await page.screenshot({ path: `${OUT}/grille_4_accueil_360.png` });
  await identityChecks(page, '360 × 640');
  const f0 = await echange(page);
  await page.waitForTimeout(2600);
  const f1 = await echange(page);
  check(f0.etat === 'fige' && f0.texte === '40 30' && f1.texte === f0.texte && /^none( none)*$/.test(f1.anim), `mouvement réduit : le tableau reste figé (${f1.texte}), aucune animation`);
  const press = await page.locator('[data-testid=play]').evaluate((e) => { const c = getComputedStyle(e); return c.transitionDuration + ' ' + c.animationName; });
  check(/^0s( |,|$)/.test(press) && press.endsWith('none'), `mouvement réduit : le volet ne bascule plus (${press})`);
  // Couché : l'affiche à gauche, le tableau à droite, tout tient dans l'écran.
  await page.setViewportSize({ width: 640, height: 360 });
  await page.waitForTimeout(300);
  const dedans = await page.evaluate(() => [...document.querySelectorAll('.title-screen button, .logo h1, .tableau-tete')].every((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }));
  const chevauche = await page.evaluate(() => { const a = document.querySelector('.affiche').getBoundingClientRect(); const t = document.querySelector('.tableau-menu').getBoundingClientRect(); const dans = [...document.querySelectorAll('.logo h1, .logo p, .affiche-tete span')].every((e) => { const r = e.getBoundingClientRect(); return r.left >= a.left && r.right <= a.right + 0.5; }); return a.right > t.left || !dans; });
  check(dedans && !chevauche, '640 × 360 couché : titre et volets dans l’écran, les textes de l’affiche restent entre ses couloirs');
  await page.screenshot({ path: `${OUT}/grille_5_accueil_couche.png` });
  await ctx.close();
}

async function main() {
  await startServer();
  const exe = process.env.CI ? undefined : process.env.PW_CHROMIUM ?? (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
  const browser = await chromium.launch(exe ? { executablePath: exe } : {});
  try {
    await phone(browser);
    await smallPhone(browser);
  } finally {
    await browser.close();
    server?.kill();
  }
  if (failures) throw new Error(`${failures} point(s) de la grille sous la barre`);
  log('grille tenue');
}

main().catch((e) => {
  console.error(e);
  server?.kill();
  process.exit(1);
});
