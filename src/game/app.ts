/**
 * Application : navigation entre écrans, état global (réglages, profil, carrière
 * chargée), lancement des matchs (carrière, match rapide, deux joueurs, défis).
 */
import { Input } from '../input/input';
import { Audio } from '../audio/audio';
import { SaveStore, browserStorage, newSave, LENGTH_GAMES, type Profile, type SaveData, type Settings } from '../save/save';
import { MatchRunner, type DrillKind, type MatchResult } from './matchRunner';
import type { MatchFormat } from '../match/scoring';
import type { PlayerDef, Stats } from '../data/players';
import { playerById } from '../data/players';
import type { CareerState } from '../career/types';
import { currentEvent, myMatch, opponentId, opponentSkill, opponentStats, recordMatch, tourById, type MatchOutcome } from '../career/career';
import { effectiveStats } from '../career/progression';
import { defForTour } from '../data/tourDef';
import { titleScreen, optionsScreen, helpScreen } from '../ui/screens/title';
import { slotsScreen, newCareerScreen } from '../ui/screens/career';
import { hubScreen } from '../ui/screens/hub';
import { bracketScreen, introScreen } from '../ui/screens/tournament';
import { resultScreen, type ResultView } from '../ui/screens/result';
import { quickScreen, drillsScreen, DRILL_MEDALS } from '../ui/screens/quick';
import { toast } from '../ui/dom';
import { latestSlot } from './accueil';
import { needsGuide } from '../match/guide';
import { BOUTONS_RETOUR, type ActionRetour, type EtatRetour } from '../native/retour';

export type ScreenName = 'title' | 'slots' | 'new-career' | 'hub' | 'bracket' | 'intro' | 'match' | 'result' | 'quick' | 'drills' | 'options' | 'help';

export interface QuickSetup {
  p0: string;
  p1: string;
  venueId: string;
  skill: number;
  duo: boolean;
}

export class App {
  readonly input = new Input();
  readonly audio = new Audio();
  readonly store = new SaveStore(browserStorage());
  readonly touch = typeof matchMedia !== 'undefined' && (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);
  settings: Settings;
  profile: Profile;
  slot: number | null = null;
  save: SaveData | null = null;
  runner: MatchRunner | null = null;
  screen: ScreenName = 'title';
  hubTab = 'accueil';
  lastQuick: QuickSetup = { p0: 'kev', p1: 'ines', venueId: 'port-soleil', skill: 0.8, duo: false };
  private playStart = 0;

  constructor(readonly root: HTMLElement) {
    this.settings = this.store.loadSettings(this.touch);
    this.profile = this.store.loadProfile();
    // Une carrière déjà commencée prouve que le joueur sait frapper : pas de main fantôme.
    if (!this.profile.seenTutorial && this.hasCareer()) {
      this.profile.seenTutorial = true;
      this.saveProfile();
    }
    this.applySettings();
    const unlock = (): void => {
      this.audio.unlock();
      if (this.screen !== 'match') this.audio.startMusic();
    };
    window.addEventListener('pointerdown', unlock, { once: false });
    window.addEventListener('keydown', unlock, { once: false });
  }

  get career(): CareerState | null {
    return this.save?.career ?? null;
  }

  applySettings(): void {
    this.audio.vol = { master: this.settings.master, music: this.settings.music, sfx: this.settings.sfx };
    this.audio.umpire = this.settings.umpire;
    this.audio.apply();
  }

  saveSettings(): void {
    this.store.saveSettings(this.settings);
    this.applySettings();
  }

  saveProfile(): void {
    this.store.saveProfile(this.profile);
  }

  /** Écrit la carrière en cours (avec le temps de jeu). */
  persist(): void {
    if (this.slot === null || !this.save) return;
    const now = performance.now();
    if (this.playStart) this.save.playTime += Math.round((now - this.playStart) / 1000);
    this.playStart = now;
    if (!this.store.write(this.slot, this.save)) toast('Sauvegarde impossible : stockage plein');
  }

  /** Une carrière au moins est sauvegardée. */
  hasCareer(): boolean {
    return latestSlot(this.store.summaries()) !== null;
  }

  /** Accueil, « Reprendre la carrière » : rouvre la carrière jouée le plus récemment. */
  resumeCareer(): void {
    const slot = latestSlot(this.store.summaries());
    if (slot !== null && this.loadSlot(slot)) {
      this.hubTab = 'accueil';
      this.go('hub');
    } else this.go('slots');
  }

  /** Accueil, « Jouer » : premier match guidé, tout de suite (le joueur sert en premier). */
  playFirst(): void {
    this.playQuick({ ...this.lastQuick, duo: false }, true);
  }

  loadSlot(slot: number): boolean {
    const r = this.store.read(slot);
    if (!r.data) {
      if (r.error) toast(`Sauvegarde illisible : ${r.error}`);
      return false;
    }
    if (r.restored) toast('Sauvegarde restaurée depuis la copie de secours');
    this.slot = slot;
    this.save = r.data;
    this.playStart = performance.now();
    return true;
  }

  startCareer(slot: number, career: CareerState): void {
    this.slot = slot;
    this.save = newSave(career);
    this.playStart = performance.now();
    this.persist();
  }

  // ——— Appli Android ———

  /** Bouton « retour » de l'écran affiché, s'il en a un. */
  private boutonRetour(): HTMLElement | null {
    for (const sel of BOUTONS_RETOUR) {
      const el = this.root.querySelector<HTMLElement>(sel);
      if (el && !(el as HTMLButtonElement).disabled) return el;
    }
    return null;
  }

  /** Ce que voit le joueur (bouton retour du téléphone). */
  etatRetour(): EtatRetour {
    return { ecran: this.screen, pause: this.runner?.isPaused ?? false, fini: this.runner?.isEnded ?? false, bouton: !!this.boutonRetour() };
  }

  /** Applique l'action du bouton retour (sauf « quitter »). */
  retour(a: Exclude<ActionRetour, 'quitter'>): void {
    if (a === 'pause' || a === 'reprendre') this.runner?.pause(a === 'pause');
    else if (a === 'bouton') this.boutonRetour()?.click();
    else if (a === 'titre') this.go('title');
  }

  /** L'appli passe derrière (true) ou revient (false) : match en pause, son coupé, carrière sauvegardée. */
  veille(active: boolean): void {
    this.audio.suspend(active);
    if (!active) return;
    this.runner?.pause(true);
    this.persist();
  }

  go(name: ScreenName, arg?: unknown): void {
    if (this.runner && name !== 'match') {
      this.runner.stop();
      this.runner = null;
    }
    this.screen = name;
    document.body.dataset.screen = name;
    this.root.innerHTML = '';
    let el: HTMLElement | null = null;
    switch (name) {
      case 'title':
        el = titleScreen(this);
        break;
      case 'options':
        el = optionsScreen(this, (arg as ScreenName | undefined) ?? 'title');
        break;
      case 'help':
        el = helpScreen(this);
        break;
      case 'slots':
        el = slotsScreen(this);
        break;
      case 'new-career':
        el = newCareerScreen(this, arg as number);
        break;
      case 'hub':
        el = hubScreen(this);
        break;
      case 'bracket':
        el = bracketScreen(this);
        break;
      case 'intro':
        el = introScreen(this);
        break;
      case 'result':
        el = resultScreen(this, arg as ResultView);
        break;
      case 'quick':
        el = quickScreen(this, (arg as boolean | undefined) ?? false);
        break;
      case 'drills':
        el = drillsScreen(this);
        break;
      case 'match':
        break;
    }
    if (el) this.root.appendChild(el);
    if (name !== 'match') {
      this.audio.startMusic();
      window.scrollTo(0, 0);
    } else this.audio.stopMusic();
  }

  format(final = false): MatchFormat {
    return { setsToWin: final ? 2 : 1, games: LENGTH_GAMES[this.settings.matchLength], decisivePoint: this.settings.decisivePoint };
  }

  private launch(cfg: { p0: { def: PlayerDef; stats: Stats; skill: number; human: boolean }; p1: { def: PlayerDef; stats: Stats; skill: number; human: boolean }; venueId: string; format: MatchFormat; drill?: DrillKind; serveFirst?: boolean }, onEnd: (r: MatchResult) => void, onQuit: () => void): void {
    this.go('match');
    const seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;
    const humans: [boolean, boolean] = [cfg.p0.human, cfg.p1.human];
    this.runner = new MatchRunner(
      this.root,
      {
        config: {
          players: [cfg.p0, cfg.p1],
          venueId: cfg.venueId,
          format: cfg.format,
          seed,
          specials: true,
          autoSwing: [cfg.p0.human && this.settings.autoSwing, cfg.p1.human && this.settings.autoSwing],
          firstServer: cfg.drill || cfg.serveFirst ? 0 : seed % 2 === 0 ? 0 : 1,
          drill: !!cfg.drill,
        },
        humans,
        drill: cfg.drill,
        guide: needsGuide(this.profile.seenTutorial, humans, !!cfg.drill),
        onGuided: () => {
          this.profile.seenTutorial = true;
          this.saveProfile();
        },
        onEnd,
        onQuit,
      },
      this.input,
      this.audio,
      this.settings,
    );
    this.runner.start();
  }

  /** Match de carrière contre l'adversaire du tableau. */
  playCareerMatch(): void {
    const c = this.career;
    if (!c) return;
    const mm = myMatch(c);
    const oppId = opponentId(c);
    if (!mm || !oppId) return;
    const tp = tourById(c, oppId)!;
    const ev = currentEvent(c);
    const final = mm.round === 'finale' && (ev.tier === 'couronne' || ev.tier === 'majeur') && this.settings.matchLength !== 'long';
    const me = playerById(c.playerId);
    this.launch(
      {
        p0: { def: me, stats: effectiveStats(c), skill: 1, human: true },
        p1: { def: defForTour(tp), stats: opponentStats(c, oppId), skill: opponentSkill(c, oppId, mm.round), human: false },
        venueId: ev.venueId,
        format: this.format(final),
      },
      (r) => this.onCareerResult(r),
      () => this.go('hub'),
    );
  }

  private onCareerResult(r: MatchResult): void {
    const c = this.career!;
    const won = r.winner === 0 && !r.abandoned;
    const gamesWon = r.score.split(' ').reduce((a, s) => a + Number(s.split('-')[0] ?? 0), 0);
    const out: MatchOutcome = recordMatch(c, {
      won,
      score: r.score,
      gamesWon,
      aces: r.stats[0].aces,
      winners: r.stats[0].winners,
      specials: r.stats[0].specials,
      perfects: r.stats[0].perfects,
      longestRally: r.longestRally,
      fastestServe: r.stats[0].maxServe * 6.3,
    });
    this.persist();
    this.go('result', { kind: 'career', result: r, outcome: out } satisfies ResultView);
  }

  playQuick(q: QuickSetup, first = false): void {
    this.lastQuick = q;
    const a = playerById(q.p0);
    const b = playerById(q.p1);
    this.launch(
      {
        p0: { def: a, stats: { ...a.stats }, skill: 1, human: true },
        p1: { def: b, stats: { ...b.stats }, skill: q.duo ? 1 : q.skill, human: q.duo },
        venueId: q.venueId,
        format: this.format(false),
        serveFirst: first,
      },
      (r) => {
        this.profile.exhibitions++;
        if (r.winner === 0 && !r.abandoned) this.profile.exhibitionWins++;
        this.saveProfile();
        this.go('result', { kind: 'quick', result: r, first } satisfies ResultView);
      },
      () => this.go(first ? 'title' : 'quick', q.duo),
    );
  }

  playDrill(kind: DrillKind, playerId: string): void {
    const a = playerById(playerId);
    const coach = playerById(kind === 'endurance' ? 'taro' : 'mira');
    this.launch(
      {
        p0: { def: a, stats: { ...a.stats }, skill: 1, human: true },
        p1: { def: coach, stats: { ...coach.stats }, skill: kind === 'endurance' ? 0.95 : 0.75, human: false },
        venueId: kind === 'service' ? 'azur' : kind === 'cibles' ? 'verdelys' : 'port-soleil',
        format: { setsToWin: 1, games: 6, decisivePoint: true },
        drill: kind,
      },
      (r) => {
        const score = r.drillScore ?? 0;
        const th = DRILL_MEDALS[kind];
        const medal = score >= th[2] ? 3 : score >= th[1] ? 2 : score >= th[0] ? 1 : 0;
        const prev = this.profile.drills[kind] ?? 0;
        if (medal > prev) this.profile.drills[kind] = medal;
        this.saveProfile();
        this.go('result', { kind: 'drill', result: r, drill: kind, medal } satisfies ResultView);
      },
      () => this.go('drills'),
    );
  }
}
