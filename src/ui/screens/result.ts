/**
 * Bilan après match : titre qui varie, score, phrase qui nomme la performance (ou la cause de
 * la défaite), puis la prochaine récompense en dernier. Les éléments arrivent en file, toutes
 * les 300 ms ; le bouton principal relance (ou continue) en un toucher.
 */
import type { App } from '../../game/app';
import type { MatchResult, DrillKind } from '../../game/matchRunner';
import { el, esc, onAct, stars } from '../dom';
import { vectorPortrait } from '../portrait';
import { myMatch, type MatchOutcome } from '../../career/career';
import { ROUND_LABEL } from '../../career/types';
import { MAX_LEVEL, xpForLevel } from '../../career/progression';
import { playerById } from '../../data/players';
import { KMH } from '../../match/constants';
import { DRILL_INFO, DRILL_MEDALS, LEVELS } from './quick';
import { artUrl } from '../art';
import { nextReward, performanceLine, resultTitle, type MatchSummary, type NextContext } from '../../game/praise';

export type ResultView =
  | { kind: 'career'; result: MatchResult; outcome: MatchOutcome }
  | { kind: 'quick'; result: MatchResult; first?: boolean }
  | { kind: 'drill'; result: MatchResult; drill: DrillKind; medal: number };

function statsTable(r: MatchResult): string {
  const [a, b] = r.stats;
  const pct = (x: number, y: number): string => (y ? `${Math.round((x / y) * 100)} %` : '–');
  const rows: [string, string, string][] = [
    ['Points gagnés', String(a.points), String(b.points)],
    ['Aces', String(a.aces), String(b.aces)],
    ['Doubles fautes', String(a.doubleFaults), String(b.doubleFaults)],
    ['Premières balles', pct(a.firstServesIn, a.firstServes), pct(b.firstServesIn, b.firstServes)],
    ['Coups gagnants', String(a.winners), String(b.winners)],
    ['Fautes', String(a.errors), String(b.errors)],
    ['Frappes parfaites', String(a.perfects), String(b.perfects)],
    ['Coups signature', String(a.specials), String(b.specials)],
    ['Service le plus rapide', `${Math.round(a.maxServe * KMH)} km/h`, `${Math.round(b.maxServe * KMH)} km/h`],
  ];
  return `<details class="mstats-box"><summary>Statistiques du match</summary><table class="mstats"><thead><tr><th>${esc(r.names[0])}</th><th></th><th>${esc(r.names[1])}</th></tr></thead><tbody>${rows.map((r2) => `<tr><td>${r2[1]}</td><th>${r2[0]}</th><td>${r2[2]}</td></tr>`).join('')}</tbody></table><p class="muted">Plus long échange : ${r.longestRally} frappes</p></details>`;
}

/** Un élément de la file : il arrive 300 ms après le précédent. */
const pop = (i: number, html: string, cls = ''): string => `<div class="pop ${cls}" style="--i:${i}">${html}</div>`;

function drillResult(app: App, root: HTMLElement, view: Extract<ResultView, { kind: 'drill' }>): HTMLElement {
  const r = view.result;
  const info = DRILL_INFO[view.drill];
  const score = r.drillScore ?? 0;
  const medal = view.medal === 3 ? 'Médaille d’or !' : view.medal === 2 ? 'Médaille d’argent' : view.medal === 1 ? 'Médaille de bronze' : 'Pas de médaille cette fois';
  const next = nextReward({ kind: 'drill', score, medal: view.medal, thresholds: DRILL_MEDALS[view.drill] });
  root.innerHTML = `<div class="result-card ${view.medal ? 'won' : 'lost'}">
    ${pop(0, `<h2>${esc(info.name)}</h2>`)}
    ${pop(1, `<p class="big-score" data-testid="score">${score}</p>`)}
    ${pop(2, `<p class="medal">${stars(view.medal)}</p><p>${medal}</p>`)}
    ${pop(3, `<p class="next" data-testid="next-reward">${esc(next)}</p>`)}
    <div class="actions"><button class="btn primary big" data-act="again" data-testid="again">Resservir</button><button class="btn ghost" data-act="drills" data-testid="continue-result">Défis</button></div></div>`;
  onAct(root, (act) => {
    app.audio.click();
    if (act === 'again') app.playDrill(view.drill, app.lastQuick.p0);
    else app.go('drills');
  });
  return root;
}

function nextFor(app: App, view: Exclude<ResultView, { kind: 'drill' }>, won: boolean): NextContext {
  if (view.kind === 'quick') {
    const q = app.lastQuick;
    const i = LEVELS.findIndex(([v]) => v === q.skill);
    const up = i >= 0 ? LEVELS[i + 1] : undefined;
    return { kind: 'quick', won, firstMatch: !!view.first, nextLevel: up ? up[1] : null, duo: q.duo };
  }
  const c = app.career!;
  const mm = c.run ? myMatch(c) : null;
  const max = c.level >= MAX_LEVEL;
  return { kind: 'career', won, title: view.outcome.title, nextRound: mm ? ROUND_LABEL[mm.round] : null, xpToNext: max ? 0 : xpForLevel(c.level) - c.xp, nextLevel: max ? null : c.level + 1 };
}

export function resultScreen(app: App, view: ResultView): HTMLElement {
  const root = el('div', 'screen paper result-screen');
  if (view.kind === 'drill') return drillResult(app, root, view);
  const r = view.result;
  const duo = view.kind === 'quick' && app.lastQuick.duo;
  // À deux, le bilan est écrit du point de vue du vainqueur.
  const side = duo ? r.winner : 0;
  const won = duo ? !r.abandoned : r.winner === 0 && !r.abandoned;
  const sum: MatchSummary = {
    won,
    abandoned: r.abandoned,
    score: side === 0 ? r.score : r.score.split(' ').map((s) => s.split('-').reverse().join('-')).join(' '),
    me: r.stats[side],
    them: r.stats[side === 0 ? 1 : 0],
    longestRally: r.longestRally,
    opponent: r.names[side === 0 ? 1 : 0],
  };
  const title = view.kind === 'career' && view.outcome.title ? '🏆 Champion !' : duo && !r.abandoned ? `Victoire de ${r.names[r.winner]}` : resultTitle(sum);
  const winnerDef = view.kind === 'quick' ? playerById(r.winner === 0 ? app.lastQuick.p0 : app.lastQuick.p1) : won ? playerById(app.career!.playerId) : null;
  const showPortrait = won && winnerDef;
  let extra = '';
  if (view.kind === 'career') {
    const o = view.outcome;
    extra = `<p>+${o.xp} XP${o.levels ? ` · <b>Niveau supérieur ! (+${o.levels * 2} points de stats)</b>` : ''}</p>
      ${o.achievements.map((a) => `<p class="ach-new">★ Succès débloqué : ${esc(a)}</p>`).join('')}
      ${o.eventOver ? `<p>${esc(app.career!.news[0] ?? '')}</p>` : ''}`;
  }
  const next = nextReward(nextFor(app, view, won));
  let i = 0;
  root.innerHTML = `<div class="result-card ${won ? 'won' : 'lost'}" data-testid="result-card">
      ${showPortrait ? pop(i++, `<img class="win-portrait" src="${artUrl(`joueur_${winnerDef.id}`) ?? vectorPortrait(winnerDef, 220, 'joie')}" alt="">`) : ''}
      ${pop(i++, `<h2 class="${view.kind === 'career' && view.outcome.title ? 'gold' : ''}" data-testid="result-title">${won ? '' : '<span class="mark" aria-hidden="true">✕</span> '}${esc(title)}</h2>`)}
      ${pop(i++, `<p class="big-score" data-testid="score">${esc(r.abandoned ? 'Abandon' : r.score)}</p>`)}
      ${pop(i++, `<p class="perf" data-testid="performance">${esc(performanceLine(sum))}</p>`)}
      ${extra ? pop(i++, extra) : ''}
      ${pop(i++, `<p class="next" data-testid="next-reward"><span aria-hidden="true">➜</span> ${esc(next)}</p>`)}
      <div class="actions">
        ${view.kind === 'career' ? '<button class="btn primary big" data-act="continue" data-testid="continue-result">Continuer</button>' : '<button class="btn primary big" data-act="again" data-testid="again">Revanche</button><button class="btn ghost" data-act="menu" data-testid="continue-result">Menu</button>'}
      </div>
      ${statsTable(r)}</div>`;
  onAct(root, (act) => {
    app.audio.click();
    if (act === 'continue') {
      const c = app.career!;
      app.go(c.run ? 'bracket' : 'hub');
    } else if (act === 'again') app.playQuick(app.lastQuick);
    else if (act === 'menu') app.go('title');
  });
  return root;
}
