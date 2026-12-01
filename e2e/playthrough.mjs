/**
 * Parcours complet dans le vrai navigateur : réglages, aide, création de carrière,
 * tous les onglets, un tournoi entier (matchs joués au clavier puis finis par l'IA),
 * rechargement de la sauvegarde, match rapide, deux joueurs, défi, puis le tout sur
 * téléphone avec les commandes tactiles. Échoue à la moindre erreur console.
 * Usage : npm run build && npm run e2e   (BASE_URL pour viser un autre serveur)
 */
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, existsSync } from 'node:fs';

const OUT = 'e2e/out';
mkdirSync(OUT, { recursive: true });
const PORT = 4179;
const BASE = process.env.BASE_URL ?? `http://localhost:${PORT}/`;
let server = null;

const log = (...a) => console.log('[e2e]', ...a);
function fail(msg) {
  throw new Error(msg);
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
  fail('serveur de prévisualisation injoignable');
}

const errors = [];
function watch(page) {
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
}
async function waitScreen(page, name, timeout = 60000) {
  await page.waitForFunction((n) => document.body.dataset.screen === n, name, { timeout });
}
const click = (page, id) => page.locator(`[data-testid="${id}"]`).first().click();
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` });

/** Joue quelques secondes au clavier, puis laisse l'IA finir en accéléré. */
async function playMatch(page, label, { keyboard = true, pause = false } = {}) {
  await waitScreen(page, 'match');
  await page.waitForSelector('[data-testid=hud]');
  if (label === 'tour1') {
    // Entrée sur le court : carte du court et bandes de cinéma, le jeu attend ; un appui la passe.
    await page.waitForSelector('[data-testid=intro]');
    if (!(await page.evaluate(() => window.__kevace.app.runner.inIntro))) fail('pas d’entrée sur le court');
    if (!(await page.evaluate(() => document.querySelector('.match-screen').classList.contains('intro')))) fail('bandes de cinéma absentes');
    await page.waitForTimeout(700);
    const t0 = await page.evaluate(() => window.__kevace.match());
    await shot(page, '03_entree');
    await page.keyboard.press('KeyJ');
    await page.waitForFunction(() => !window.__kevace.app.runner.inIntro && !document.querySelector('.match-screen').classList.contains('intro'), null, { timeout: 3000 });
    const t1 = await page.evaluate(() => window.__kevace.match());
    if (JSON.stringify(t0) !== JSON.stringify(t1)) fail('le match a avancé pendant l’entrée');
  }
  if (keyboard) {
    // Service : lancer puis frappe.
    await page.waitForTimeout(600);
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('KeyJ');
      await page.waitForTimeout(450);
    }
    await page.keyboard.down('KeyD');
    await page.keyboard.press('KeyK');
    await page.waitForTimeout(500);
    await page.keyboard.up('KeyD');
    await page.keyboard.press('Space');
  }
  const m = await page.evaluate(() => window.__kevace.match());
  if (!m) fail(`${label} : pas de match en cours`);
  if (pause) {
    await click(page, 'pause');
    await page.waitForSelector('[data-testid=resume]', { state: 'visible' });
    await shot(page, '04_pause');
    await click(page, 'resume');
  }
  await page.evaluate(() => window.__kevace.setAuto(true, 1));
  await page.waitForTimeout(1500);
  await shot(page, `03_match_${label}`);
  await page.evaluate(() => window.__kevace.setAuto(true, 40));
  await waitScreen(page, 'result', 180000);
  const score = await page.locator('[data-testid=score]').textContent();
  log(`${label} : ${score}`);
  return score;
}

async function desktop(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page);
  await page.goto(BASE);
  await waitScreen(page, 'title');
  await page.waitForTimeout(800);
  await shot(page, '01_titre');

  // Options : matchs éclair, arbitre vocal coupé.
  await click(page, 'options');
  await waitScreen(page, 'options');
  await click(page, 'len-eclair');
  await click(page, 'opt-umpire');
  await shot(page, '02_options');
  await click(page, 'options-back');
  await waitScreen(page, 'title');
  await click(page, 'help');
  await waitScreen(page, 'help');
  await page.goBack().catch(() => {});
  await page.goto(BASE);
  await waitScreen(page, 'title');

  // Nouvelle carrière.
  await click(page, 'career');
  await waitScreen(page, 'slots');
  await click(page, 'slot-new-0');
  await waitScreen(page, 'new-career');
  await click(page, 'pick-lenny');
  await click(page, 'diff-facile');
  await shot(page, '05_choix_joueur');
  await click(page, 'start-career');
  await waitScreen(page, 'hub');
  await shot(page, '06_circuit');
  const c0 = await page.evaluate(() => window.__kevace.career());
  if (c0.playerId !== 'lenny') fail(`mauvais joueur : ${c0.playerId}`);
  for (const t of ['classement', 'calendrier', 'joueur', 'boutique', 'trophees', 'accueil']) {
    await click(page, `tab-${t}`);
    if ((await page.evaluate(() => document.body.dataset.screen)) !== 'hub') fail(`onglet ${t}`);
    if (t === 'classement') await shot(page, '07_classement');
  }

  // Tournoi complet.
  await click(page, 'play-event');
  await waitScreen(page, 'bracket');
  await shot(page, '08_tableau');
  let n = 0;
  while (await page.locator('[data-testid=next-match]').count()) {
    await click(page, 'next-match');
    await waitScreen(page, 'intro');
    if (n === 0) await shot(page, '09_presentation');
    await click(page, 'kickoff');
    await playMatch(page, `tour${n + 1}`, { keyboard: n === 0, pause: n === 0 });
    if (n === 0) await shot(page, '10_resultat');
    await click(page, 'continue-result');
    await waitScreen(page, 'bracket');
    n++;
    if (n > 4) fail('tournoi sans fin');
  }
  await click(page, 'close-event');
  await waitScreen(page, 'hub');
  const c1 = await page.evaluate(() => window.__kevace.career());
  if (c1.week !== 1) fail(`semaine attendue 1, obtenue ${c1.week}`);
  if (c1.totals.matches !== n) fail('matchs non comptés');
  log(`tournoi terminé en ${n} match(s), ${c1.points} pts`);

  // Rechargement : la carrière est bien sauvegardée.
  await page.reload();
  await waitScreen(page, 'title');
  await click(page, 'career');
  await waitScreen(page, 'slots');
  await click(page, 'slot-load-0');
  await waitScreen(page, 'hub');
  const c2 = await page.evaluate(() => window.__kevace.career());
  if (c2.week !== 1 || c2.totals.matches !== n) fail('sauvegarde non relue');
  // Impasse sur un tournoi.
  await click(page, 'skip-event');
  const c3 = await page.evaluate(() => window.__kevace.career());
  if (c3.week !== 2) fail('impasse non prise en compte');
  await click(page, 'hub-menu');
  await waitScreen(page, 'title');

  // Match rapide.
  await click(page, 'quick');
  await waitScreen(page, 'quick');
  await click(page, 'p0-axel');
  await click(page, 'p1-zelie');
  await click(page, 'venue-lumen');
  await click(page, 'skill-0.6');
  await click(page, 'play-quick');
  await playMatch(page, 'rapide', { keyboard: true });
  await shot(page, '11_resultat_rapide');
  await click(page, 'continue-result');
  await waitScreen(page, 'title');

  // Deux joueurs : on lance puis on abandonne.
  await click(page, 'duo');
  await waitScreen(page, 'quick');
  await click(page, 'play-quick');
  await waitScreen(page, 'match');
  await page.keyboard.press('KeyF');
  await page.keyboard.press('KeyJ');
  await page.waitForTimeout(500);
  await page.keyboard.press('Escape');
  await page.waitForSelector('[data-testid=quit]', { state: 'visible' });
  await click(page, 'quit');
  await waitScreen(page, 'result');
  await click(page, 'continue-result');

  // Défi.
  await click(page, 'drills');
  await waitScreen(page, 'drills');
  await click(page, 'drill-cibles');
  await waitScreen(page, 'match');
  await page.waitForSelector('[data-testid=drill]');
  await page.evaluate(() => window.__kevace.setAuto(true, 1));
  await page.waitForTimeout(1500);
  await shot(page, '12_defi');
  await page.evaluate(() => window.__kevace.setAuto(true, 30));
  await waitScreen(page, 'result', 180000);
  log(`défi cibles : ${await page.locator('[data-testid=score]').textContent()}`);
  await page.close();
}

async function phone(browser) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  const page = await ctx.newPage();
  watch(page);
  await page.goto(BASE);
  await waitScreen(page, 'title');
  await page.waitForTimeout(600);
  await shot(page, '20_mobile_titre');
  await click(page, 'quick');
  await waitScreen(page, 'quick');
  await click(page, 'venue-verdelys');
  await click(page, 'play-quick');
  await waitScreen(page, 'match');
  await page.waitForSelector('[data-testid=touch-lift]');
  // Joystick : glisser vers la droite.
  const stick = await page.locator('[data-testid=stick]').boundingBox();
  await page.touchscreen.tap(stick.x + 60, stick.y + 100);
  await page.mouse.move(stick.x + 60, stick.y + 100);
  for (let i = 0; i < 5; i++) {
    await page.locator('[data-testid=touch-lift]').dispatchEvent('pointerdown');
    await page.locator('[data-testid=touch-lift]').dispatchEvent('pointerup');
    await page.waitForTimeout(500);
  }
  await page.evaluate(() => window.__kevace.setAuto(true, 1));
  await page.waitForTimeout(2500);
  const fps = await page.evaluate(() => window.__kevace.fps());
  log(`fps mobile (émulé) : ${Math.round(fps)}`);
  await shot(page, '21_mobile_match');
  await page.evaluate(() => window.__kevace.setAuto(true, 40));
  await waitScreen(page, 'result', 180000);
  await shot(page, '22_mobile_resultat');
  await click(page, 'continue-result');
  await click(page, 'career');
  await waitScreen(page, 'slots');
  await click(page, 'slot-new-1');
  await waitScreen(page, 'new-career');
  await shot(page, '23_mobile_choix');
  await click(page, 'start-career');
  await waitScreen(page, 'hub');
  await shot(page, '24_mobile_circuit');
  // Paysage.
  await page.setViewportSize({ width: 844, height: 390 });
  await click(page, 'play-event');
  await waitScreen(page, 'bracket');
  await click(page, 'next-match');
  await click(page, 'kickoff');
  await waitScreen(page, 'match');
  await page.evaluate(() => window.__kevace.setAuto(true, 1));
  await page.waitForTimeout(2000);
  await shot(page, '25_mobile_paysage');
  // Le stade remplit l'écran jusque dans les coins (plus de triangles noirs en paysage).
  const corners = await page.evaluate(() => {
    const c = document.querySelector('canvas.court');
    const g = c.getContext('2d');
    return [[3, c.height * 0.35], [c.width - 4, c.height * 0.35], [3, c.height - 4], [c.width - 4, c.height - 4]].map(([x, y]) => {
      const d = g.getImageData(Math.round(x), Math.round(y), 1, 1).data;
      return d[0] + d[1] + d[2];
    });
  });
  if (corners.some((v) => v < 90)) fail(`coin noir en paysage : ${corners.join(', ')}`);
  await ctx.close();
}

async function main() {
  await startServer();
  const exe = process.env.PW_CHROMIUM ?? (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
  const browser = await chromium.launch(exe ? { executablePath: exe } : {});
  try {
    await desktop(browser);
    await phone(browser);
  } finally {
    await browser.close();
    server?.kill();
  }
  const real = errors.filter((e) => !/favicon|speechSynthesis/i.test(e));
  if (real.length) fail(`erreurs console :\n${real.join('\n')}`);
  log('parcours complet OK');
}

main().catch((e) => {
  console.error(e);
  server?.kill();
  process.exit(1);
});
