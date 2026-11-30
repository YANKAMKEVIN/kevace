/**
 * Parcours complet de l'appli Android de KEVACE sur un vrai Android (émulateur de la CI ou
 * téléphone branché en USB) : installation, démarrage, polices embarquées, pont natif, menus et
 * carrière au doigt, vrai match au doigt (service au bouton Frappe, joystick tactile), bouton
 * retour (menus, carrière, tableau, présentation, pause, reprise, résultat, titre), arrière-plan
 * (match en pause, carrière sauvegardée), paysage, cadence d'images, puis sortie de l'appli.
 *
 * Lancer : npm run mobile:test -- [chemin/vers/app.apk]
 * (APK de debug par défaut : il autorise l'inspection de la WebView par adb)
 */
import { back, check, diag, finish, front, homeAndBack, inForeground, launch, measureFps, MIN_FPS, rotate, screenPoint, sh, shot, sleep, tapOn, until, VERSION } from './android-kit.mjs';

const APK = process.argv[2] || 'android/app/build/outputs/apk/debug/app-debug.apk';
const enPause = (page) => page.evaluate(() => window.__kevace.app.runner?.isPaused ?? false);
const match = (page) => page.evaluate(() => window.__kevace.match());

/** Bouton retour, puis attente de l'écran attendu. */
async function retourVers(page, attendu, libelle) {
  await back();
  if (await until(page, libelle, (e) => window.__kevace.screen() === e, 8000, attendu)) check(true, libelle);
  else await diag(libelle);
}

/** Toucher, puis attente de l'écran attendu. */
async function vers(page, sel, attendu, libelle) {
  await tapOn(page, sel);
  return until(page, libelle, (e) => window.__kevace.screen() === e, 15000, attendu);
}

/** Remet l'appli au premier plan et le match en marche (l'écran d'accueil d'Android repasse
 * parfois devant l'appli sur l'émulateur, ce qui met le match en pause). */
async function enJeu(page) {
  await front();
  if (!(await enPause(page))) return;
  await tapOn(page, '[data-testid=resume]');
  await page.waitForFunction(() => !window.__kevace.app.runner?.isPaused, null, { timeout: 5000 }).catch(() => {});
}

let error = null;
try {
  const t0 = Date.now();
  const page = await launch(APK);
  await until(page, 'le jeu démarre', () => window.__kevace?.screen() === 'title' && !!document.querySelector('[data-testid=career]'), 60000);
  check(true, `appli ouverte et écran titre affiché en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  // Charge les polices depuis les fichiers de l'appli (elles ne sont lues qu'à leur premier usage).
  await page.evaluate(() => Promise.all(['900 20px Fraunces', '700 20px "DM Sans"'].map((f) => document.fonts.load(f))).then(() => document.fonts.ready)).catch(() => {});
  check(
    await page.evaluate(() => ['Fraunces', 'DM Sans'].every((n) => [...document.fonts].some((f) => f.family.replace(/"/g, '') === n && f.status === 'loaded'))),
    'polices embarquées chargées (hors ligne)',
  );
  check(await page.evaluate(() => window.Capacitor?.isNativePlatform() && document.documentElement.classList.contains('natif')), 'pont natif Capacitor actif');
  check((await sh('logcat -d -s Capacitor/Console:*')).includes(`KEVACE natif prêt v${VERSION}`), `plugin App branché (journal : « natif prêt v${VERSION} »)`);
  check(await page.evaluate(() => !navigator.serviceWorker?.controller), "pas de service worker dans l'appli (fichiers déjà embarqués)");
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'portrait : aucun débordement horizontal');
  await shot('1-titre');

  // Menus au doigt ; le bouton retour fait comme leur bouton « Retour ».
  for (const [bouton, ecran] of [['options', 'options'], ['quick', 'quick'], ['help', 'help']]) {
    await vers(page, `[data-testid=${bouton}]`, ecran, `${ecran} au toucher`);
    await retourVers(page, 'title', `retour depuis ${ecran} : titre`);
  }

  // Carrière : emplacements, choix du joueur ; le retour remonte d'un cran.
  await vers(page, '[data-testid=career]', 'slots', 'emplacements de carrière');
  await vers(page, '[data-testid=slot-new-0]', 'new-career', 'choix du joueur');
  await retourVers(page, 'slots', 'retour sur le choix du joueur : emplacements');
  await vers(page, '[data-testid=slot-new-0]', 'new-career', 'choix du joueur');
  await vers(page, '[data-testid=start-career]', 'hub', 'circuit de la nouvelle carrière');
  await shot('2-circuit');
  await retourVers(page, 'title', 'retour depuis le circuit : titre (carrière sauvegardée)');
  await vers(page, '[data-testid=career]', 'slots', 'emplacements de carrière');
  await vers(page, '[data-testid=slot-load-0]', 'hub', 'carrière reprise');

  // Tournoi : tableau, présentation du match ; le retour remonte d'un cran.
  await vers(page, '[data-testid=play-event]', 'bracket', 'tableau du tournoi');
  await retourVers(page, 'hub', 'retour depuis le tableau : circuit');
  await vers(page, '[data-testid=play-event]', 'bracket', 'tableau du tournoi');
  await vers(page, '[data-testid=next-match]', 'intro', 'présentation du match');
  await retourVers(page, 'bracket', 'retour sur la présentation : tableau');
  await vers(page, '[data-testid=next-match]', 'intro', 'présentation du match');
  await tapOn(page, '[data-testid=kickoff]');
  if (!(await until(page, 'le match commence', () => window.__kevace.screen() === 'match' && !!window.__kevace.match(), 20000))) throw new Error("le match n'a pas commencé");

  // Le joystick tactile déplace le joueur (même au service, le long de la ligne de fond).
  let bouge = false;
  for (let k = 0; k < 4 && !bouge; k++) {
    await enJeu(page);
    const p0 = (await match(page)).me;
    const z = await page.evaluate(() => { const b = document.querySelector('[data-testid=stick]').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
    const a = await screenPoint(page, z.x, z.y);
    const b = await screenPoint(page, z.x + (k % 2 ? -60 : 60), z.y);
    await sh(`input swipe ${a.x} ${a.y} ${b.x} ${b.y} 1500`);
    const p1 = (await match(page)).me;
    bouge = Math.hypot(p1.x - p0.x, p1.y - p0.y) > 0.3;
  }
  check(bouge, 'joystick tactile : le joueur se déplace au doigt');
  // Bouton Frappe : au service, il lance la balle ; en échange, il frappe.
  await enJeu(page);
  const avant = await match(page);
  await tapOn(page, '[data-testid=touch-lift]', { holdMs: 200 });
  await sleep(600);
  const apres = await match(page);
  check(avant.score.server !== 0 || avant.phase !== 'serve' || apres.phase !== 'serve' || apres.score.played > avant.score.played, `bouton Frappe sous le doigt (${avant.phase} → ${apres.phase})`);
  await shot('3-match');

  await enJeu(page);
  const fps = await measureFps(page);
  check(fps >= MIN_FPS, `cadence en match : ${fps.toFixed(0)} images/s (minimum ${MIN_FPS} sur l'émulateur sans carte graphique)`);

  // Bouton retour en plein match : pause ; une deuxième fois : reprise.
  await enJeu(page);
  await back();
  if (await until(page, 'retour en plein match', () => window.__kevace.app.runner?.isPaused === true, 8000)) check((await page.evaluate(() => window.__kevace.screen())) === 'match', "retour en plein match : pause (l'appli ne se ferme pas)");
  else await diag('retour en plein match');
  await shot('4-pause');
  await back();
  if (await until(page, 'retour en pause', () => window.__kevace.app.runner?.isPaused === false, 8000)) check(true, 'retour en pause : le match reprend');
  else await diag('retour en pause');

  // Arrière-plan (bouton accueil) : match en pause, carrière sauvegardée.
  await enJeu(page);
  await page.evaluate(() => localStorage.removeItem('kevace.slot0'));
  await homeAndBack();
  await sleep(1500);
  const sauve = await page.evaluate(() => !!localStorage.getItem('kevace.slot0'));
  const pause = await enPause(page);
  if (!check(sauve && pause, `après un passage en arrière-plan : match en pause et carrière sauvegardée (sauvegarde : ${sauve})`)) await diag('après accueil');

  // Paysage (téléphone tenu à l'horizontale), en pause.
  if (!pause) await back();
  await rotate(page, 1);
  const land = await page.evaluate(() => {
    const inside = (sel) => { const b = document.querySelector(sel)?.getBoundingClientRect(); return !!b && b.width > 0 && b.left >= -1 && b.right <= innerWidth + 1 && b.top >= -1 && b.bottom <= innerHeight + 1; };
    const c = document.querySelector('canvas.court').getBoundingClientRect();
    return { w: innerWidth, h: innerHeight, landscape: innerWidth > innerHeight, overflow: document.documentElement.scrollWidth > innerWidth + 1, canvas: c.width >= innerWidth - 1 && c.height >= innerHeight - 1, reprendre: inside('[data-testid=resume]'), abandonner: inside('[data-testid=quit]') };
  });
  check(land.landscape && !land.overflow && land.canvas && land.reprendre && land.abandonner, `paysage : court plein écran et menu de pause entier (${JSON.stringify(land)})`);
  await shot('5-paysage');
  await rotate(page, 0);

  // Abandon au doigt, résultat, puis le retour remonte jusqu'au titre et quitte l'appli.
  await vers(page, '[data-testid=quit]', 'result', 'résultat après « Abandonner »');
  await retourVers(page, 'bracket', 'retour sur le résultat : tableau');
  await retourVers(page, 'hub', 'retour depuis le tableau : circuit');
  await retourVers(page, 'title', 'retour depuis le circuit : titre');
  await sleep(800);
  await back();
  await sleep(2500);
  if (!check(!(await inForeground()), "retour depuis le titre : l'appli se ferme")) await diag('retour au titre');
} catch (e) {
  error = e;
  if (/closed/.test(String(e))) {
    await diag('page de la WebView fermée').catch(() => {});
    console.log((await sh('logcat -d -v time').catch(() => '')).split('\n').filter((l) => /chromium|WebView|renderer|lowmem|lmkd|kill|crash|SIGSEGV|OOM/i.test(l)).slice(-40).map((l) => '      | ' + l.trim()).join('\n'));
  }
}
await finish(error);
