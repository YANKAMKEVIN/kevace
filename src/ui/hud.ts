/** Tableau de score à volets, ardoises des jauges Soleil, annonces et vitesse de service pendant le match. */
import type { MatchEngine } from '../match/engine';
import { pointLabel, pressureLabel, scoreCall, type Side } from '../match/scoring';
import { SPECIAL_INFO } from '../data/players';
import { esc } from './dom';
import { SPECIAL_COLORS } from '../render/theme';
import { palierEchange } from '../render/impact';
import { ligneTableau, valeurs, type LigneTableau } from './identite/tableau';

export class Hud {
  readonly root: HTMLElement;
  private board: HTMLElement;
  private meters: HTMLElement[];
  private banner: HTMLElement;
  private sub: HTMLElement;
  private speed: HTMLElement;
  private pressure: HTMLElement;
  private key = '';
  /** Valeurs des plaques au dernier affichage, par ligne (haut, bas) : seules celles qui changent basculent. */
  private avant: [string[] | null, string[] | null] = [null, null];
  private bannerT = 0;
  private speedT = 0;
  private rally: HTMLElement;
  private rallyT = 0;

  constructor(parent: HTMLElement, eng: MatchEngine) {
    this.root = document.createElement('div');
    this.root.className = 'hud';
    this.root.dataset.testid = 'hud';
    this.root.innerHTML = `
      <div class="board" data-testid="scoreboard" role="table" aria-label="Tableau de score"></div>
      <div class="pressure"></div>
      <div class="meters">
        ${eng.players
          .map(
            (p, i) => `<div class="meter m${i}" title="${esc(SPECIAL_INFO[p.def.special].name)}">
              <span class="meter-name">☀ ${esc(SPECIAL_INFO[p.def.special].name)}</span>
              <span class="meter-bar"><i style="background:${SPECIAL_COLORS[p.def.special]}"></i></span></div>`,
          )
          .join('')}
      </div>
      <div class="banner"><b></b><small></small></div>
      <div class="speed"></div>
      <div class="rally" data-testid="rally" aria-live="off"></div>
      <button type="button" class="pause-btn" data-act="pause" data-testid="pause" aria-label="Pause"><span aria-hidden="true">❚❚</span></button>`;
    parent.appendChild(this.root);
    this.board = this.root.querySelector('.board')!;
    this.meters = [...this.root.querySelectorAll<HTMLElement>('.meter')];
    this.banner = this.root.querySelector('.banner b')!;
    this.sub = this.root.querySelector('.banner small')!;
    this.speed = this.root.querySelector('.speed')!;
    this.pressure = this.root.querySelector('.pressure')!;
    this.rally = this.root.querySelector('.rally')!;
  }

  /** Compteur d'échange : apparaît dès la 4e frappe, bat à chaque coup, se dore quand l'échange dure. */
  echange(n: number): void {
    const p = palierEchange(n);
    if (!p) return;
    const r = this.rally;
    r.textContent = p.texte;
    r.dataset.niveau = String(p.niveau);
    r.classList.add('in');
    r.classList.remove('bat');
    void r.offsetWidth;
    r.classList.add('bat');
    this.rallyT = 0;
  }

  /** Fin du point : la plaque reste un instant (plus longtemps après un bel échange), puis s'en va. */
  finEchange(n: number): void {
    if (!this.rally.classList.contains('in')) return;
    this.rallyT = n >= 10 ? 1.6 : 0.6;
  }

  show(text: string, sub = '', ms = 1300): void {
    this.banner.textContent = text;
    this.sub.textContent = sub;
    this.banner.parentElement!.classList.add('in');
    this.bannerT = ms / 1000;
  }

  showSpeed(kmh: number): void {
    this.speed.textContent = `${Math.round(kmh)} km/h`;
    this.speed.classList.add('in');
    this.speedT = 1.6;
  }

  update(eng: MatchEngine, dt: number): void {
    if (this.bannerT > 0) {
      this.bannerT -= dt;
      if (this.bannerT <= 0) this.banner.parentElement!.classList.remove('in');
    }
    if (this.rallyT > 0) {
      this.rallyT -= dt;
      if (this.rallyT <= 0) this.rally.classList.remove('in', 'bat');
    }
    if (this.speedT > 0) {
      this.speedT -= dt;
      if (this.speedT <= 0) this.speed.classList.remove('in');
    }
    const s = eng.score;
    const key = JSON.stringify([s.points, s.games, s.sets, s.server, s.tiebreak, s.history.length]);
    if (key !== this.key) {
      this.key = key;
      const ligne = (i: Side): LigneTableau => {
        const p = eng.players[i];
        return {
          nom: p.def.short,
          couleur: p.def.colors.shirt,
          service: s.server === i,
          sets: s.history.map((h) => ({ jeux: h[i], gagne: h[i] > h[i === 0 ? 1 : 0] })),
          jeux: s.games[i],
          points: s.winner === -1 ? pointLabel(s, i) : '',
        };
      };
      const lignes = [ligne(1), ligne(0)] as const;
      this.board.innerHTML = lignes.map((l, k) => ligneTableau(l, this.avant[k as 0 | 1])).join('');
      this.avant = [valeurs(lignes[0]), valeurs(lignes[1])];
      const pr = s.winner === -1 ? pressureLabel(s) : null;
      this.pressure.textContent = pr ?? (s.tiebreak ? 'Jeu décisif' : '');
      this.pressure.classList.toggle('in', !!pr || s.tiebreak);
    }
    eng.players.forEach((p, i) => {
      const m = this.meters[i]!;
      (m.querySelector('i') as HTMLElement).style.width = `${p.meter}%`;
      m.classList.toggle('full', p.meter >= 100);
      m.classList.toggle('armed', p.armed);
    });
  }

  call(eng: MatchEngine): string {
    return scoreCall(eng.score);
  }
}

const WORDS: Record<string, string> = { '0': 'zéro', '15': 'quinze', '30': 'trente', '40': 'quarante' };
/** Annonce écrite → texte parlé. */
export function spoken(call: string): string {
  return call.replace(/\b(0|15|30|40)\b/g, (m) => WORDS[m] ?? m).replace('–', ',');
}
