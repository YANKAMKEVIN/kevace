/**
 * Écran de match : boucle à pas fixe, lecture des commandes, IA, rendu, HUD, sons,
 * pause (y compris quand l'onglet passe en arrière-plan) et fin de match.
 */
import { MatchEngine, type MatchConfig } from '../match/engine';
import { aiIntent, assistMove, newBrain, type Brain } from '../match/ai';
import { DT, HALF_L, HALF_W, SERVICE_Y } from '../match/constants';
import { IDLE, REASON_LABEL, type Intent, type MatchEvent } from '../match/types';
import { other, pressureLabel, type Side } from '../match/scoring';
import { SURFACES } from '../data/venues';
import type { PlayerStats } from '../match/player';
import { beauEchange } from '../render/director';
import { Renderer } from '../render/renderer';
import { Hud, spoken } from '../ui/hud';
import { mountTouch, setSpecialReady } from '../input/touch';
import type { Input } from '../input/input';
import type { Audio } from '../audio/audio';
import type { Settings } from '../save/save';
import { artImage } from '../ui/art';
import { esc, onAct } from '../ui/dom';
import { SPECIAL_INFO } from '../data/players';
import { CORAL, CREAM, SPECIAL_COLORS, SUN } from '../render/theme';
import { ARRET_S, forceFrappe, natureFrappe } from '../render/impact';
import { mouvementReduit } from '../ui/identite/mouvement';
import { guideStep, isFirstGesture } from '../match/guide';
import { GuideOverlay } from '../ui/guide';

export type DrillKind = 'cibles' | 'service' | 'endurance';

export interface MatchResult {
  winner: Side;
  /** Score du point de vue du joueur 0, ex. « 4-2 » ou « 6-4 3-6 7-5 ». */
  score: string;
  stats: [PlayerStats, PlayerStats];
  longestRally: number;
  abandoned: boolean;
  /** Noms courts des deux joueurs (côté 0, côté 1). */
  names: [string, string];
  /** Résultat d'un défi d'entraînement. */
  drillScore?: number;
}

export interface MatchSetup {
  config: MatchConfig;
  humans: [boolean, boolean];
  drill?: DrillKind;
  onEnd: (r: MatchResult) => void;
  onQuit: () => void;
  /** Premier match : main fantôme jusqu'à la première frappe du joueur. */
  guide?: boolean;
  /** Appelé une fois, à la première frappe guidée. */
  onGuided?: () => void;
}

export function scoreString(eng: MatchEngine, side: Side): string {
  const o = other(side);
  const parts = eng.score.history.map((h) => `${h[side]}-${h[o]}`);
  if (eng.score.winner === -1 && (eng.score.games[0] || eng.score.games[1])) parts.push(`${eng.score.games[side]}-${eng.score.games[o]}`);
  return parts.join(' ') || '0-0';
}

export class MatchRunner {
  readonly engine: MatchEngine;
  private renderer: Renderer;
  private hud: Hud;
  private root: HTMLElement;
  private canvas: HTMLCanvasElement;
  private raf = 0;
  private last = 0;
  private acc = 0;
  private brains: [Brain, Brain];
  private paused = false;
  private ended = false;
  private endT = 0;
  private auto = false;
  /** Le dernier coup annoncé était un « Parfait » (l'événement précède la frappe). */
  private parfait = false;
  /** Arrêt sur frappe restant (s de temps réel). */
  private arret = 0;
  private readonly reduit = mouvementReduit();
  private autoSpeed = 1;
  private unmountTouch: (() => void) | null = null;
  private guide: GuideOverlay | null = null;
  private onVis = (): void => {
    if (document.hidden) this.pause(true);
  };
  private onResize = (): void => this.resize();
  // Défis.
  private drillCount = 0;
  private drillScore = 0;
  private drillStreak = 0;
  private drillTime = 0;
  fps = 60;

  constructor(
    parent: HTMLElement,
    private setup: MatchSetup,
    private input: Input,
    private audio: Audio,
    private settings: Settings,
  ) {
    this.engine = new MatchEngine(setup.config);
    this.brains = [newBrain(0, setup.config.seed + 101), newBrain(1, setup.config.seed + 202)];
    this.root = document.createElement('div');
    this.root.className = 'match-screen';
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'court';
    this.root.appendChild(this.canvas);
    parent.appendChild(this.root);
    this.renderer = new Renderer(this.canvas);
    this.renderer.setVenue(this.engine.venue, artImage(`court_${this.engine.venue.id}`));
    this.renderer.reading.humans = [setup.humans[0], setup.humans[1]];
    this.renderer.reading.reset();
    this.hud = new Hud(this.root, this.engine);
    input.duo = setup.humans[0] && setup.humans[1];
    const touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    if (touch && setup.humans[0]) this.unmountTouch = mountTouch(this.root, input, settings.leftHanded);
    this.root.classList.toggle('has-touch', !!this.unmountTouch);
    this.buildPause();
    if (setup.guide) this.guide = new GuideOverlay(this.root, !!this.unmountTouch);
    onAct(this.root, (act) => this.onAction(act));
    this.resize();
    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVis);
    if (setup.drill) this.initDrill();
    else this.buildIntro();
  }

  /** Entrée sur le court : bandes de cinéma, nom du court, caméra qui descend du décor. Un appui la passe. */
  private buildIntro(): void {
    const v = this.engine.venue;
    const card = document.createElement('div');
    card.className = 'intro-card';
    card.dataset.testid = 'intro';
    card.innerHTML = `<small>${esc(SURFACES[v.surface].name)}</small><b>${esc(v.name)}</b><em>${esc(this.engine.players[1].def.short)} – ${esc(this.engine.players[0].def.short)}</em>`;
    this.root.appendChild(card);
    this.root.classList.add('intro');
    this.renderer.director.startIntro();
    this.audio.crowd(0.7);
    const skip = (): void => this.renderer.director.skipIntro();
    this.root.addEventListener('pointerdown', skip, { once: true });
    window.addEventListener('keydown', skip, { once: true });
    this.endIntro = (): void => {
      this.root.classList.remove('intro');
      window.removeEventListener('keydown', skip);
      this.endIntro = null;
      setTimeout(() => card.remove(), 500);
    };
  }
  private endIntro: (() => void) | null = null;
  /** L'entrée sur le court est-elle encore à l'écran ? */
  get inIntro(): boolean { return this.renderer.director.introActive; }

  private buildPause(): void {
    const m = document.createElement('div');
    m.className = 'pause-menu';
    m.innerHTML = `<div class="card planche" role="dialog" aria-modal="true" aria-label="Pause">
      <h2>Pause</h2>
      <button class="btn primary" data-act="resume" data-testid="resume">Reprendre</button>
      ${this.setup.drill ? '' : '<button class="btn" data-act="sim-rest" data-testid="sim-rest">Laisser l’IA finir le match</button>'}
      <button class="btn" data-act="mute">Couper / remettre le son</button>
      <button class="btn ghost" data-act="quit" data-testid="quit">${this.setup.drill ? 'Quitter le défi' : 'Abandonner'}</button>
      <p class="hint">Déplacement : ZQSD / WASD ou flèches · Frappe J · Slice K · Lob L · Coup signature Espace</p>
    </div>`;
    this.root.appendChild(m);
  }

  private onAction(act: string): void {
    this.audio.click();
    if (act === 'pause') this.pause(true);
    else if (act === 'resume') this.pause(false);
    else if (act === 'mute') this.audio.toggleMute();
    else if (act === 'sim-rest') {
      this.pause(false);
      this.setAuto(true, 12);
    } else if (act === 'quit') {
      if (this.setup.drill) this.finish(true);
      else this.finish(true);
    }
  }

  get isPaused(): boolean { return this.paused; }
  get isEnded(): boolean { return this.ended || this.engine.over; }

  pause(on: boolean): void {
    if (this.ended) return;
    this.paused = on;
    this.root.classList.toggle('paused', on);
  }

  /** IA aux commandes des humains, temps accéléré (tests, « laisser finir »). */
  setAuto(on: boolean, speed = 1): void {
    this.auto = on;
    this.autoSpeed = speed;
  }

  private resize(): void {
    const touch = !!this.unmountTouch;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const portrait = h > w;
    const q = this.settings.quality === 'auto' ? (w * h > 1600 * 1000 || touch ? 'basse' : 'haute') : this.settings.quality;
    this.renderer.resize({ w, h, top: portrait ? 78 + h * 0.08 : Math.max(56, h * 0.2), bottom: touch ? (portrait ? 190 : 20) : 8 }, q === 'basse' && touch ? 'basse' : q === 'basse' ? 'basse' : 'haute');
    this.guide?.place();
  }

  /** Main fantôme : l'étape du moment (cachée pendant l'entrée, la pause et le jeu automatique). */
  private updateGuide(): void {
    if (!this.guide) return;
    const eng = this.engine;
    const hide = this.paused || this.auto || this.ended || this.renderer.director.introActive;
    this.guide.update(hide ? null : guideStep({ phase: eng.phase, server: eng.score.server, hitter: eng.ball.hitter }, false, !!this.unmountTouch));
  }

  /** Le joueur a frappé : la main s'efface et ne reviendra plus. */
  private guided(): void {
    if (!this.guide) return;
    this.guide.remove();
    this.guide = null;
    this.setup.onGuided?.();
  }

  /** La main fantôme est-elle à l'écran ? (parcours automatisés) */
  get guiding(): boolean { return !!this.guide && this.root.classList.contains('guiding'); }

  start(): void {
    this.last = performance.now();
    const loop = (t: number): void => {
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (t - this.last) / 1000);
      this.last = t;
      this.fps = this.fps * 0.95 + (dt > 0 ? 1 / dt : 60) * 0.05;
      this.frame(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVis);
    this.unmountTouch?.();
    this.endIntro?.();
    this.root.remove();
    this.input.duo = false;
  }

  private humanIntent(side: Side): Intent {
    const pad = this.input.read(side);
    if (pad.pause) this.pause(!this.paused);
    const eng = this.engine;
    const toNet = side === 0 ? -pad.ay : pad.ay;
    const it: Intent = { mx: pad.ax, my: toNet, press: pad.press, hold: pad.hold, special: pad.special, aimX: pad.ax, aimY: toNet };
    if (this.settings.assistMove && Math.abs(pad.ax) + Math.abs(pad.ay) < 0.1) {
      const a = assistMove(eng, side);
      it.mx = a.mx;
      it.my = a.my;
    }
    return it;
  }

  private frame(dt: number): void {
    const eng = this.engine;
    const dir = this.renderer.director;
    dir.calm = this.auto;
    if (this.auto && dir.introActive) dir.skipIntro();
    if (!dir.introActive && this.endIntro) this.endIntro();
    if (!this.paused) {
      const b = eng.ball;
      const pr = eng.score.winner === -1 && !this.setup.drill ? pressureLabel(eng.score) : null;
      const ballN = b.live ? (this.renderer.projectPoint(b.x, b.y, b.z).x / Math.max(1, window.innerWidth)) * 2 - 1 : 0;
      const depthN = b.live ? b.y / HALF_L : 0;
      dir.update(dt, ballN, !!pr && /set|match/.test(pr), depthN);
      if (this.ended) dir.cheer = Math.max(dir.cheer, 0.8);
    }
    if (dir.introActive) {
      // Pendant l'entrée, le jeu attend : les appuis ne servent qu'à la passer.
      this.input.endFrame();
      this.renderer.draw(eng, this.paused ? 0 : dt);
      this.hud.update(eng, dt);
      return;
    }
    if (!this.paused) {
      let speed = (this.auto ? this.autoSpeed : dir.timeScale) * this.settings.gameSpeed;
      if (this.arret > 0) {
        // Arrêt sur frappe : le jeu se fige un instant, l'onde d'impact continue de s'ouvrir.
        this.arret -= dt;
        speed *= 0.04;
      }
      this.acc += dt * speed;
      const humanIts: [Intent | null, Intent | null] = [null, null];
      for (const s of [0, 1] as Side[]) if (this.setup.humans[s] && !this.auto) humanIts[s] = this.humanIntent(s);
      this.input.endFrame();
      let steps = 0;
      const maxSteps = this.auto ? 400 : 14;
      while (this.acc >= DT && steps < maxSteps) {
        this.acc -= DT;
        const its: [Intent, Intent] = [IDLE, IDLE];
        for (const s of [0, 1] as Side[]) {
          const h = humanIts[s];
          if (h) {
            its[s] = h;
            // Les fronts ne valent que pour le premier pas de l'image.
            humanIts[s] = { ...h, press: null, special: false };
          } else its[s] = aiIntent(this.brains[s], eng);
        }
        eng.step(its);
        for (const e of eng.drain()) this.onEvent(e);
        steps++;
        if (this.setup.drill) this.drillTick(DT);
      }
      if (steps >= maxSteps) this.acc = 0;
    } else {
      // En pause : on surveille quand même la touche de reprise.
      for (const s of [0, 1] as Side[]) if (this.setup.humans[s]) this.humanIntent(s);
      this.input.endFrame();
    }
    if (this.ended) {
      this.endT -= dt;
      if (this.endT <= 0) this.complete();
    } else if (eng.over) this.end();
    this.renderer.draw(eng, this.paused ? 0 : dt);
    this.hud.update(eng, dt);
    this.updateGuide();
    if (this.unmountTouch) {
      const me = eng.players[0];
      setSpecialReady(this.root, me.meter >= 100, me.armed);
    }
  }

  private onEvent(e: MatchEvent): void {
    const eng = this.engine;
    const fx = this.renderer.fx;
    const b = eng.ball;
    if (this.guide && !this.auto && isFirstGesture(e)) this.guided();
    switch (e.t) {
      case 'hit': {
        const special = e.kind === 'special';
        const nature = natureFrappe(e.kind, this.parfait);
        this.parfait = false;
        const teinte = nature === 'signature' ? SPECIAL_COLORS[eng.players[e.by].def.special] ?? SUN : nature === 'parfait' ? SUN : nature === 'smash' ? CORAL : CREAM;
        fx.impact(b.x, b.y, b.z, forceFrappe(e.speed, nature), teinte, this.reduit);
        if (!this.auto && !this.reduit) this.arret = Math.max(this.arret, ARRET_S[nature]);
        this.hud.echange(eng.rally);
        this.audio.hit(e.speed / 220, special);
        if (special) {
          fx.flash = 1;
          fx.shake = 0.6;
          const p = eng.players[e.by];
          this.hud.show(SPECIAL_INFO[p.def.special].name, p.def.short, 1100);
        } else if (e.kind === 'smash') fx.shake = 0.35;
        if (e.kind === 'service' || (special && b.serve)) {
          this.hud.showSpeed(e.speed);
          if (this.setup.drill === 'service' && e.by === 0) {
            this.drillCount++;
            this.updateDrillBox();
          }
        }
        if (this.settings.vibration && this.setup.humans[e.by] && navigator.vibrate) navigator.vibrate(special ? 40 : 12);
        break;
      }
      case 'perfect':
        this.parfait = true;
        if (this.setup.humans[e.by]) fx.text(b.x, b.y, b.z + 0.6, 'Parfait !', SUN);
        break;
      case 'bounce': {
        this.audio.bounce(eng.surf === undefined ? 'dur' : eng.venue.surface);
        const dust = eng.venue.surface === 'terre' ? '#e08a5c' : eng.venue.surface === 'sable' ? '#f0b46a' : eng.venue.surface === 'gazon' ? '#a8d08a' : '#ffffff';
        fx.dust(e.x, e.y, dust);
        if (eng.venue.surface === 'terre' || eng.venue.surface === 'sable') fx.mark(e.x, e.y);
        if (!e.good) fx.text(e.x, e.y, 0.6, 'Out', CORAL);
        break;
      }
      case 'net':
        this.audio.net();
        break;
      case 'fault':
        this.hud.show(e.double ? 'Double faute' : 'Faute', e.double ? '' : 'Deuxième balle', 1100);
        this.audio.say(e.double ? 'Double faute' : 'Faute');
        break;
      case 'let':
        break;
      case 'special-ready':
        if (this.setup.humans[e.by]) {
          this.audio.ready();
          this.hud.show('☀ Coup signature prêt', this.unmountTouch ? 'Touche ☀ puis frappe' : 'Espace puis frappe', 1200);
        }
        break;
      case 'point': {
        this.hud.finEchange(eng.rally);
        const w = eng.players[e.winner];
        const human = this.setup.humans[e.winner];
        const big = e.reason === 'gagnant' || e.reason === 'ace';
        this.audio.crowd(big ? 0.8 : 0.4);
        if (!big && eng.rally > 6) this.audio.ooh();
        const bel = beauEchange(eng.rally, big);
        this.direct(bel ? 'decisif' : big || eng.rally > 8 ? 'fort' : 'normal', e.winner);
        const label = bel ? 'Quel échange !' : REASON_LABEL[e.reason];
        if (this.setup.drill) break;
        this.hud.show(label, `${bel ? `${eng.rally} frappes · ` : ''}Point ${w.def.short}${human && !this.setup.humans[other(e.winner)] ? ' ✦' : ''}`, bel ? 1800 : 1300);
        setTimeout(() => {
          if (!this.ended) this.audio.say(spoken(this.hud.call(eng)));
        }, 700);
        break;
      }
      case 'game': {
        const w = eng.players[e.winner];
        setTimeout(() => {
          if (eng.score.winner === -1) {
            this.hud.show(`Jeu ${w.def.short}`, `${eng.score.games[0]} – ${eng.score.games[1]}`, 1400);
            this.audio.say(`Jeu, ${w.def.short}`);
          }
        }, 900);
        break;
      }
      case 'set':
        this.direct('decisif', e.winner);
        break;
      case 'match': {
        const w = eng.players[e.winner];
        this.hud.show('Jeu, set et match', w.def.name, 2600);
        this.audio.say(`Jeu, set et match, ${w.def.short}`);
        this.audio.jingle(this.setup.humans[e.winner] || !this.setup.humans.includes(true));
        fx.confetti(0, e.winner === 0 ? -HALF_L / 2 : HALF_L / 2);
        this.direct('decisif', e.winner);
        break;
      }
    }
  }

  /** La réalisation met le point en valeur : public debout, coup de zoom sur le vainqueur, ralenti s'il est décisif. */
  private direct(weight: 'normal' | 'fort' | 'decisif', winner: Side): void {
    const p = this.engine.players[winner];
    const q = this.renderer.projectPoint(p.x, p.y, 1);
    this.renderer.director.point(weight, q.x / Math.max(1, window.innerWidth), q.y / Math.max(1, window.innerHeight));
    if (weight === 'decisif' && !this.auto) {
      this.audio.slowmo();
      if (this.settings.vibration && navigator.vibrate) navigator.vibrate([30, 60, 30]);
    }
  }

  private end(): void {
    this.ended = true;
    this.endT = this.auto ? 0.3 : 2.8;
  }

  private complete(): void {
    if (this.raf === 0) return;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.setup.onEnd(this.result(false));
  }

  private result(abandoned: boolean): MatchResult {
    const eng = this.engine;
    let winner = eng.score.winner === -1 ? 1 : (eng.score.winner as Side);
    if (abandoned) winner = this.setup.humans[0] ? 1 : 0;
    return {
      winner,
      score: scoreString(eng, 0),
      stats: [eng.players[0].st, eng.players[1].st],
      longestRally: eng.longestRally,
      abandoned,
      names: [eng.players[0].def.short, eng.players[1].def.short],
      drillScore: this.setup.drill ? this.drillScore : undefined,
    };
  }

  private finish(abandoned: boolean): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (this.setup.drill) this.setup.onEnd(this.result(false));
    else if (abandoned) this.setup.onEnd(this.result(true));
  }

  // --- Défis d'entraînement -------------------------------------------------

  private initDrill(): void {
    const k = this.setup.drill!;
    const box = document.createElement('div');
    box.className = 'drill-box';
    box.dataset.testid = 'drill';
    this.root.appendChild(box);
    if (k === 'cibles') this.newTarget();
    if (k === 'service') this.renderer.target = { x: -HALF_W + 0.8, y: SERVICE_Y - 0.9, r: 0.9 };
    this.updateDrillBox();
  }

  private newTarget(): void {
    const r = this.engine.rng;
    this.renderer.target = { x: r.range(-HALF_W + 1, HALF_W - 1), y: r.range(SERVICE_Y - 1, HALF_L - 1.2), r: 1.15 };
  }

  private updateDrillBox(): void {
    const box = this.root.querySelector<HTMLElement>('.drill-box');
    if (!box) return;
    const k = this.setup.drill;
    const label = k === 'cibles' ? `Cibles : ${this.drillScore} · Balles ${this.drillCount}/12` : k === 'service' ? `Services réussis : ${this.drillScore} · ${this.drillCount}/10` : `Série : ${this.drillStreak} · Record ${this.drillScore} · ${Math.max(0, Math.ceil(90 - this.drillTime))} s`;
    box.innerHTML = `<b>${esc(label)}</b>`;
  }

  private drillHit = false;
  private drillTick(dt: number): void {
    const eng = this.engine;
    const k = this.setup.drill!;
    this.drillTime += dt;
    // Suivi des frappes du joueur et des rebonds via l'état de la balle.
    const b = eng.ball;
    if (eng.phase === 'rally' && b.hitter === 0 && b.bounces === 0) this.drillHit = true;
    if (this.drillHit && b.hitter === 0 && b.bounces === 1 && b.firstBounce) {
      this.drillHit = false;
      if (k === 'service' && !b.serve) return;
      const t = this.renderer.target;
      if (k === 'endurance') {
        if (b.firstBounce.y > 0) this.drillStreak++;
        this.drillScore = Math.max(this.drillScore, this.drillStreak);
      } else {
        if (k === 'cibles') this.drillCount++;
        if (t && Math.hypot(b.firstBounce.x - t.x, b.firstBounce.y - t.y) <= t.r) {
          this.drillScore++;
          this.renderer.fx.text(t.x, t.y, 0.5, '+1', CREAM);
          this.audio.ready();
          if (k === 'cibles') this.newTarget();
          else this.renderer.target = { x: t.x < 0 ? -0.8 : -HALF_W + 0.8, y: SERVICE_Y - 0.9, r: 0.9 };
        }
      }
      this.updateDrillBox();
    }
    if (eng.phase === 'dead' && k === 'endurance' && this.drillStreak > 0 && eng.lastPoint) {
      this.drillStreak = 0;
      this.updateDrillBox();
    }
    if (k === 'endurance' && Math.floor(this.drillTime * 2) !== Math.floor((this.drillTime - dt) * 2)) this.updateDrillBox();
    const done = (k === 'cibles' && this.drillCount >= 12) || (k === 'service' && this.drillCount >= 10 && eng.phase === 'dead') || (k === 'endurance' && this.drillTime >= 90) || this.drillTime > 150;
    if (done && !this.ended) {
      this.ended = true;
      this.endT = 1.2;
      this.hud.show('Défi terminé', `Score : ${this.drillScore}`, 2000);
    }
  }
}
