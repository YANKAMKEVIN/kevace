/** Écran titre (avec match de démonstration en fond), options et aide. */
import type { App, ScreenName } from '../../game/app';
import { el, esc, onAct } from '../dom';
import { artUrl } from '../art';
import { MatchEngine } from '../../match/engine';
import { aiIntent, newBrain } from '../../match/ai';
import { Renderer } from '../../render/renderer';
import { DT } from '../../match/constants';
import { PLAYERS } from '../../data/players';
import { VENUES } from '../../data/venues';
import { LENGTH_LABEL, type MatchLength, type Settings } from '../../save/save';
import { SPECIAL_INFO } from '../../data/players';

/** Match IA contre IA en fond d'écran, arrêté dès que le canevas quitte la page. */
function attract(canvas: HTMLCanvasElement): void {
  const r = Math.floor(Math.random() * 1e6);
  const a = PLAYERS[r % PLAYERS.length]!;
  const b = PLAYERS[(r + 3) % PLAYERS.length]!;
  const venue = VENUES[r % VENUES.length]!;
  const eng = new MatchEngine({
    players: [
      { def: a, stats: a.stats, skill: 1, human: false },
      { def: b, stats: b.stats, skill: 1, human: false },
    ],
    venueId: venue.id,
    format: { setsToWin: 1, games: 6, decisivePoint: false },
    seed: r,
  });
  const brains = [newBrain(0, r + 1), newBrain(1, r + 2)] as const;
  const ren = new Renderer(canvas);
  ren.setVenue(venue, null);
  const fit = (): void => ren.resize({ w: window.innerWidth, h: window.innerHeight, top: window.innerHeight * 0.2, bottom: 0 }, 'basse');
  fit();
  let last = performance.now();
  let acc = 0;
  const loop = (t: number): void => {
    if (!canvas.isConnected) return;
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, (t - last) / 1000);
    last = t;
    acc += dt;
    while (acc >= DT) {
      acc -= DT;
      eng.step([aiIntent(brains[0], eng), aiIntent(brains[1], eng)]);
      eng.drain();
      if (eng.over) return;
    }
    if (canvas.width !== Math.round(window.innerWidth * Math.min(1, devicePixelRatio))) fit();
    ren.draw(eng, dt);
  };
  requestAnimationFrame(loop);
}

export function titleScreen(app: App): HTMLElement {
  const root = el('div', 'screen title-screen');
  const art = artUrl('titre');
  root.innerHTML = `
    <canvas class="attract" aria-hidden="true"></canvas>
    <div class="title-veil" ${art ? `style="background-image:linear-gradient(180deg,rgba(42,29,23,.15),rgba(42,29,23,.65)),url('${art}')"` : ''}></div>
    <div class="title-inner">
      <div class="logo"><span class="sun"></span><h1>Kev<em>Ace</em></h1><p>Circuit Soleil</p></div>
      <nav class="menu">
        <button class="btn primary big" data-act="career" data-testid="career">Carrière</button>
        <button class="btn" data-act="quick" data-testid="quick">Match rapide</button>
        <button class="btn" data-act="duo" data-testid="duo">Deux joueurs</button>
        <button class="btn" data-act="drills" data-testid="drills">Défis d’entraînement</button>
        <div class="row2">
          <button class="btn ghost" data-act="help" data-testid="help">Comment jouer</button>
          <button class="btn ghost" data-act="options" data-testid="options">Options</button>
        </div>
      </nav>
      <footer>Tennis arcade · 8 joueurs · 7 courts · ${app.touch ? 'Commandes tactiles' : 'Clavier, manette ou tactile'}</footer>
    </div>`;
  onAct(root, (act) => {
    app.audio.click();
    if (act === 'career') app.go('slots');
    else if (act === 'quick') app.go('quick', false);
    else if (act === 'duo') app.go('quick', true);
    else if (act === 'drills') app.go('drills');
    else if (act === 'help') app.go('help');
    else if (act === 'options') app.go('options', 'title');
  });
  requestAnimationFrame(() => attract(root.querySelector('canvas')!));
  return root;
}

function slider(key: keyof Settings, label: string, v: number): string {
  return `<label class="opt"><span>${esc(label)}</span><input type="range" min="0" max="1" step="0.05" value="${v}" data-key="${key}"></label>`;
}
function toggle(key: keyof Settings, label: string, v: boolean, hint = ''): string {
  return `<label class="opt"><span>${esc(label)}${hint ? `<small>${esc(hint)}</small>` : ''}</span><button class="switch ${v ? 'on' : ''}" data-act="toggle" data-key="${key}" data-testid="opt-${key}" aria-pressed="${v}"><i></i></button></label>`;
}

export function optionsScreen(app: App, back: ScreenName): HTMLElement {
  const s = app.settings;
  const root = el('div', 'screen paper options-screen');
  const render = (): void => {
    root.innerHTML = `
      <header class="bar"><button class="btn ghost small" data-act="back" data-testid="options-back">← Retour</button><h2>Options</h2></header>
      <div class="panel">
        <h3>Son</h3>
        ${slider('master', 'Volume général', s.master)}
        ${slider('music', 'Musique des menus', s.music)}
        ${slider('sfx', 'Effets sonores', s.sfx)}
        ${toggle('umpire', 'Arbitre vocal', s.umpire, 'Annonce du score par la voix du navigateur')}
        <h3>Match</h3>
        <div class="opt"><span>Durée des matchs</span><div class="seg">
          ${(Object.keys(LENGTH_LABEL) as MatchLength[]).map((k) => `<button class="${s.matchLength === k ? 'on' : ''}" data-act="length" data-val="${k}" data-key="matchLength" data-testid="len-${k}">${esc(LENGTH_LABEL[k])}</button>`).join('')}
        </div></div>
        ${toggle('decisivePoint', 'Point décisif à 40-40', s.decisivePoint, 'Pas d’avantage : un seul point décide du jeu')}
        <div class="opt"><span>Vitesse de jeu</span><div class="seg">
          ${[0.8, 1, 1.2].map((v) => `<button class="${s.gameSpeed === v ? 'on' : ''}" data-act="speed" data-val="${v}">${v === 0.8 ? 'Détente' : v === 1 ? 'Normale' : 'Turbo'}</button>`).join('')}
        </div></div>
        <h3>Assistance</h3>
        ${toggle('assistMove', 'Placement automatique', s.assistMove, 'Votre joueur court vers la balle quand vous ne touchez pas au joystick')}
        ${toggle('autoSwing', 'Frappe automatique', s.autoSwing, 'Frappe tout seul si vous n’appuyez sur rien (débutants)')}
        <h3>Affichage et appareil</h3>
        ${toggle('leftHanded', 'Mode gaucher (tactile)', s.leftHanded, 'Boutons à gauche, joystick à droite')}
        ${toggle('vibration', 'Vibrations', s.vibration)}
        <div class="opt"><span>Qualité graphique</span><div class="seg">
          ${(['auto', 'basse', 'haute'] as const).map((q) => `<button class="${s.quality === q ? 'on' : ''}" data-act="quality" data-val="${q}">${q === 'auto' ? 'Auto' : q === 'basse' ? 'Économie' : 'Haute'}</button>`).join('')}
        </div></div>
      </div>`;
  };
  render();
  root.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.dataset.key) {
      (s as unknown as Record<string, number>)[t.dataset.key] = Number(t.value);
      app.saveSettings();
    }
  });
  onAct(root, (act, t) => {
    app.audio.click();
    const key = t.dataset.key as keyof Settings | undefined;
    if (act === 'back') app.go(back);
    else if (act === 'toggle' && key) {
      (s as unknown as Record<string, boolean>)[key] = !s[key];
      app.saveSettings();
      render();
    } else if (act === 'length') {
      s.matchLength = t.dataset.val as MatchLength;
      app.saveSettings();
      render();
    } else if (act === 'speed') {
      s.gameSpeed = Number(t.dataset.val);
      app.saveSettings();
      render();
    } else if (act === 'quality') {
      s.quality = t.dataset.val as Settings['quality'];
      app.saveSettings();
      render();
    }
  });
  return root;
}

export function helpScreen(app: App): HTMLElement {
  const root = el('div', 'screen paper help-screen');
  root.innerHTML = `
    <header class="bar"><button class="btn ghost small" data-act="back">← Retour</button><h2>Comment jouer</h2></header>
    <div class="panel prose">
      <h3>Le principe</h3>
      <p>Appuyez sur un bouton de frappe <b>avant</b> que la balle n’arrive : votre joueur prépare son coup et frappe tout seul quand la balle passe à portée. Plus vous préparez tôt (et plus vous êtes bien placé), plus la frappe est puissante et précise. Un « Parfait ! » remplit la jauge Soleil.</p>
      <h3>Les coups</h3>
      <ul>
        <li><b>Frappe</b> (J ou F, bouton A) : coup lifté, rapide et sûr.</li>
        <li><b>Slice</b> (K ou G, bouton X) : balle coupée, basse et lente. Avec la direction <i>arrière</i>, c’est un <b>amorti</b>.</li>
        <li><b>Lob</b> (L ou H, bouton Y) : par-dessus l’adversaire monté au filet.</li>
        <li><b>Visée</b> : la direction tenue au moment de l’impact choisit le côté ; avant = long, arrière = court.</li>
        <li><b>Plongeon</b> : si la balle passe juste hors de portée pendant que vous préparez, votre joueur plonge.</li>
        <li><b>Smash</b> : automatique sur une balle haute près du filet.</li>
      </ul>
      <h3>Le service</h3>
      <p>Un appui lance la balle, un second la frappe. Frappez au sommet du lancer pour servir fort. Frappe = service à plat, Slice = service slicé qui s’échappe, Lob = service lifté très sûr (idéal en deuxième balle).</p>
      <h3>La jauge Soleil ☀</h3>
      <p>Pleine, elle permet d’armer le coup signature de votre joueur (Espace, bouton RB, ou ☀ sur l’écran) avant de frapper :</p>
      <ul>${PLAYERS.map((p) => `<li><b>${esc(p.short)}</b> · ${esc(SPECIAL_INFO[p.special].name)} : ${esc(SPECIAL_INFO[p.special].desc)}</li>`).join('')}</ul>
      <h3>Deux joueurs sur un clavier</h3>
      <p>Joueur 1 (bas) : ZQSD/WASD, F G H, coup signature T. Joueur 2 (haut) : flèches, J K L, coup signature I. Chaque manette pilote un joueur.</p>
      <h3>Les surfaces</h3>
      <p>Terre battue et argile : lente, rebond haut. Gazon : rapide et bas, le paradis du service-volée. Dur : équilibré. Moquette : très rapide.</p>
    </div>`;
  onAct(root, () => app.go('title'));
  return root;
}
