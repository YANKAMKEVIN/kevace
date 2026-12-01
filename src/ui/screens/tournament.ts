/** Tableau du tournoi et écran de présentation du match. */
import type { App } from '../../game/app';
import { el, esc, onAct } from '../dom';
import { portraitUrl } from '../portrait';
import { closeEvent, currentEvent, displayName, myMatch, myRank, opponentId, tourById } from '../../career/career';
import { eventById, TIER_LABEL } from '../../career/calendar';
import { ROUND_LABEL, YOU } from '../../career/types';
import { defForTour } from '../../data/tourDef';
import { SPECIAL_INFO, STYLE_LABELS, playerById, overall, type PlayerDef } from '../../data/players';
import { SURFACES, venueById } from '../../data/venues';
import { artUrl } from '../art';

function defOf(app: App, id: string): PlayerDef {
  const c = app.career!;
  return id === YOU ? playerById(c.playerId) : defForTour(tourById(c, id)!);
}

export function bracketScreen(app: App): HTMLElement {
  const c = app.career!;
  const run = c.run!;
  const ev = eventById(run.eventId);
  const root = el('div', 'screen paper bracket-screen');
  const mm = myMatch(c);
  const cell = (id: string, win: boolean): string => `<span class="${id === YOU ? 'you' : ''} ${win ? 'win' : ''}">${esc(displayName(c, id))}</span>`;
  const col = (round: typeof run.rounds[number], label: string): string =>
    `<div class="col"><h4>${label}</h4>${round.map((m) => `<div class="m ${m.a === YOU || m.b === YOU ? 'mine' : ''}">${cell(m.a, m.winner === m.a)}${cell(m.b, m.winner === m.b)}${m.score ? `<small>${esc(m.score)}</small>` : ''}</div>`).join('')}</div>`;
  const labels = ['Quarts', 'Demies', 'Finale'];
  root.innerHTML = `
    <header class="bar"><button class="btn ghost small" data-act="back">← Circuit</button><h2>${esc(ev.name)}</h2><span class="tier t-${ev.tier}">${TIER_LABEL[ev.tier]}</span></header>
    ${run.qualif ? `<div class="qualif"><h4>Qualifications</h4><div class="m mine">${cell(run.qualif.a, run.qualif.winner === run.qualif.a)}${cell(run.qualif.b, run.qualif.winner === run.qualif.b)}${run.qualif.score ? `<small>${esc(run.qualif.score)}</small>` : ''}</div></div>` : ''}
    <div class="bracket">${run.rounds.map((r, i) => col(r, labels[i]!)).join('')}${run.champion ? `<div class="col champ"><h4>Vainqueur</h4><div class="m">${cell(run.champion, true)}</div></div>` : ''}</div>
    <div class="actions">${mm ? `<button class="btn primary big" data-act="next" data-testid="next-match">${ROUND_LABEL[mm.round]} : contre ${esc(displayName(c, opponentId(c)!))}</button>` : '<button class="btn primary big" data-act="close" data-testid="close-event">Continuer</button>'}</div>`;
  onAct(root, (act) => {
    app.audio.click();
    if (act === 'back') app.go('hub');
    else if (act === 'next') app.go('intro');
    else if (act === 'close') {
      closeEvent(c);
      app.persist();
      app.go('hub');
    }
  });
  return root;
}

function vsCard(def: PlayerDef, sub: string, extra: string): string {
  return `<div class="vs-card" style="--c:${def.colors.shirt}"><img src="${portraitUrl(def, 260)}" alt=""><h3>${esc(def.name)}</h3><small>${esc(sub)}</small><p>${extra}</p></div>`;
}

export function introScreen(app: App): HTMLElement {
  const c = app.career!;
  const mm = myMatch(c)!;
  const ev = currentEvent(c);
  const v = venueById(ev.venueId);
  const opp = opponentId(c)!;
  const oDef = defOf(app, opp);
  const me = defOf(app, YOU);
  const tp = tourById(c, opp)!;
  const oRank = 1 + [...c.tour.map((p) => p.points), c.points].filter((pts) => pts > tp.points).length;
  const root = el('div', 'screen intro-screen');
  const art = artUrl(`court_${v.id}`);
  root.setAttribute('style', art ? `background-image:linear-gradient(180deg,rgba(42,29,23,.35),rgba(42,29,23,.85)),url('${art}')` : `background:linear-gradient(180deg,${v.pal.skyTop},${v.pal.crowd})`);
  root.innerHTML = `
    <div class="intro-head"><span class="tier t-${ev.tier}">${TIER_LABEL[ev.tier]}</span><h2>${esc(ev.name)}</h2><p>${ROUND_LABEL[mm.round]} · ${esc(v.name)} · ${esc(SURFACES[v.surface].name)}</p></div>
    <div class="vs">
      ${vsCard(me, `N°${myRank(c)} mondial · ${STYLE_LABELS[me.style]}`, `☀ ${esc(SPECIAL_INFO[me.special].name)}`)}
      <div class="vs-x">VS</div>
      ${vsCard(oDef, `N°${oRank} mondial · ${STYLE_LABELS[oDef.style]}`, `Note ${overall(tp.stats)} · ☀ ${esc(SPECIAL_INFO[oDef.special].name)}`)}
    </div>
    <div class="actions"><button class="btn primary big" data-act="play" data-testid="kickoff">Entrer sur le court</button><button class="btn ghost" data-act="back">Retour au tableau</button></div>
    <p class="tip">${esc(tipFor(oDef))}</p>`;
  onAct(root, (act) => {
    app.audio.click();
    if (act === 'play') app.playCareerMatch();
    else app.go('bracket');
  });
  return root;
}

function tipFor(d: PlayerDef): string {
  switch (d.style) {
    case 'service-volee':
      return 'Conseil : elle monte au filet après son service. Un lob bien placé la renvoie au fond.';
    case 'defense':
      return 'Conseil : il renvoie tout. Variez avec des amortis (Slice + arrière) pour le faire courir vers l’avant.';
    case 'canonnier':
      return 'Conseil : reculez au retour de service, et faites-le courir : il est lent.';
    case 'puissance':
      return 'Conseil : les balles slicées basses gênent les grands frappeurs.';
    case 'toucher':
      return 'Conseil : restez près de la ligne pour récupérer ses amortis.';
    case 'lifteur':
      return 'Conseil : ses balles rebondissent haut. Prenez-les tôt en avançant.';
    case 'magicien':
      return 'Conseil : ses lobs filent vers la ligne. Ne montez pas trop au filet.';
    default:
      return 'Conseil : préparez vos frappes tôt pour une puissance maximale.';
  }
}
