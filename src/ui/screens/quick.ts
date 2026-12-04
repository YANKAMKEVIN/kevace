/** Match rapide (contre l'IA ou à deux) et défis d'entraînement. */
import type { App } from '../../game/app';
import type { DrillKind } from '../../game/matchRunner';
import { el, esc, onAct, stars } from '../dom';
import { portraitUrl } from '../portrait';
import { PLAYERS, STYLE_LABELS, playerById } from '../../data/players';
import { SURFACES, VENUES } from '../../data/venues';
import { VERBE } from '../../game/accueil';

export const LEVELS: [number, string][] = [
  [0.6, 'Tranquille'],
  [0.8, 'Costaud'],
  [0.95, 'Redoutable'],
  [1.1, 'Légende'],
];

export function quickScreen(app: App, duo: boolean): HTMLElement {
  const root = el('div', 'screen paper quick-screen');
  const q = { ...app.lastQuick, duo };
  if (q.p0 === q.p1) q.p1 = PLAYERS.find((p) => p.id !== q.p0)!.id;
  const picker = (who: 'p0' | 'p1', label: string): string => `<div class="picker"><h3>${label}</h3><div class="roster small">${PLAYERS.map(
    (p) => `<button class="card-p ${q[who] === p.id ? 'on' : ''}" data-act="pick" data-who="${who}" data-id="${p.id}" data-testid="${who}-${p.id}" style="--c:${p.colors.shirt}"><img src="${portraitUrl(p, 110)}" alt=""><b>${esc(p.short)}</b></button>`,
  ).join('')}</div><p class="muted">${esc(playerById(q[who]).name)} · ${esc(STYLE_LABELS[playerById(q[who]).style])}</p></div>`;
  const render = (): void => {
    root.innerHTML = `
      <header class="bar"><button class="btn ghost small" data-act="back">← Retour</button><h2>${duo ? 'Deux joueurs' : 'Match rapide'}</h2></header>
      ${picker('p0', duo ? 'Joueur 1 (en bas)' : 'Ton joueur')}
      ${picker('p1', duo ? 'Joueur 2 (en haut)' : 'Adversaire')}
      <h3>Court</h3>
      <div class="venues">${VENUES.map((v) => `<button class="venue ${q.venueId === v.id ? 'on' : ''}" data-act="venue" data-id="${v.id}" data-testid="venue-${v.id}" style="background:linear-gradient(180deg,${v.pal.skyTop},${v.pal.skyLow} 50%,${v.pal.court} 51%)"><b>${esc(v.name)}</b><small>${esc(SURFACES[v.surface].name)}</small></button>`).join('')}</div>
      ${duo ? '<p class="muted">Joueur 1 : ZQSD/WASD + F G H (signature T). Joueur 2 : flèches + J K L (signature I). Les manettes marchent aussi.</p>' : `<h3>Niveau de l’adversaire</h3><div class="seg">${LEVELS.map(([v, l]) => `<button class="${q.skill === v ? 'on' : ''}" data-act="skill" data-val="${v}" data-testid="skill-${v}">${l}</button>`).join('')}</div>`}
      <div class="actions"><button class="btn primary big" data-act="play" data-testid="play-quick">${VERBE}</button></div>`;
  };
  render();
  onAct(root, (act, t) => {
    app.audio.click();
    if (act === 'back') app.go('title');
    else if (act === 'pick') {
      q[t.dataset.who as 'p0' | 'p1'] = t.dataset.id!;
      render();
    } else if (act === 'venue') {
      q.venueId = t.dataset.id!;
      render();
    } else if (act === 'skill') {
      q.skill = Number(t.dataset.val);
      render();
    } else if (act === 'play') app.playQuick(q);
  });
  return root;
}

export const DRILL_INFO: Record<DrillKind, { name: string; desc: string }> = {
  cibles: { name: 'Tir sur cibles', desc: '12 balles : fais rebondir tes frappes dans la cible dorée. Elle bouge à chaque réussite.' },
  service: { name: 'Coin du carré', desc: '10 services : vise la cible dans le coin du carré, au T ou sur le côté.' },
  endurance: { name: 'Mur de Taro', desc: '90 secondes face au meilleur contreur : enchaîne le plus de retours possible.' },
};
/** Seuils bronze / argent / or. */
export const DRILL_MEDALS: Record<DrillKind, [number, number, number]> = {
  cibles: [3, 5, 8],
  service: [2, 4, 6],
  endurance: [6, 12, 20],
};

export function drillsScreen(app: App): HTMLElement {
  const root = el('div', 'screen paper drills-screen');
  let pid = app.lastQuick.p0;
  const render = (): void => {
    root.innerHTML = `
      <header class="bar"><button class="btn ghost small" data-act="back">← Retour</button><h2>Défis d’entraînement</h2></header>
      <div class="roster small">${PLAYERS.map((p) => `<button class="card-p ${pid === p.id ? 'on' : ''}" data-act="pick" data-id="${p.id}" style="--c:${p.colors.shirt}"><img src="${portraitUrl(p, 110)}" alt=""><b>${esc(p.short)}</b></button>`).join('')}</div>
      <div class="drills">${(Object.keys(DRILL_INFO) as DrillKind[])
        .map((k) => {
          const th = DRILL_MEDALS[k];
          return `<div class="drill"><h3>${esc(DRILL_INFO[k].name)}</h3><p>${esc(DRILL_INFO[k].desc)}</p><p class="medal">${stars(app.profile.drills[k] ?? 0)}</p><small>Bronze ${th[0]} · Argent ${th[1]} · Or ${th[2]}</small><button class="btn primary" data-act="play" data-k="${k}" data-testid="drill-${k}">Commencer</button></div>`;
        })
        .join('')}</div>`;
  };
  render();
  onAct(root, (act, t) => {
    app.audio.click();
    if (act === 'back') app.go('title');
    else if (act === 'pick') {
      pid = t.dataset.id!;
      app.lastQuick.p0 = pid;
      render();
    } else if (act === 'play') app.playDrill(t.dataset.k as DrillKind, pid);
  });
  return root;
}
