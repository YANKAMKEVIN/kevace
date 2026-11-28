/** Emplacements de sauvegarde et création d'une carrière (choix du joueur et de la difficulté). */
import type { App } from '../../game/app';
import { el, esc, fmtTime, onAct, toast } from '../dom';
import { portraitUrl } from '../portrait';
import { PLAYERS, SPECIAL_INFO, STAT_KEYS, STAT_LABELS, STYLE_LABELS, overall, playerById } from '../../data/players';
import { CALENDAR } from '../../career/calendar';
import { DIFF_LABEL, newCareer } from '../../career/career';
import type { Difficulty } from '../../career/types';

export function statBars(stats: Record<string, number>, max = 10): string {
  return `<div class="stats">${STAT_KEYS.map(
    (k) => `<div class="st"><span>${STAT_LABELS[k]}</span><b><i style="width:${(Math.min(max, stats[k]!) / max) * 100}%"></i></b><em>${Math.round(stats[k]! * 10) / 10}</em></div>`,
  ).join('')}</div>`;
}

export function slotsScreen(app: App): HTMLElement {
  const root = el('div', 'screen paper slots-screen');
  const render = (): void => {
    const sums = app.store.summaries();
    root.innerHTML = `
      <header class="bar"><button class="btn ghost small" data-act="back">← Retour</button><h2>Carrière</h2></header>
      <p class="lead">Partez du bas du classement mondial et grimpez jusqu’à la Couronne Solaire. Trois carrières peuvent coexister.</p>
      <div class="slots">
        ${sums
          .map((s, i) => {
            if (!s) return `<div class="slot empty"><h3>Emplacement ${i + 1}</h3><p>Libre</p><button class="btn primary" data-act="new" data-slot="${i}" data-testid="slot-new-${i}">Nouvelle carrière</button><button class="btn ghost small" data-act="import" data-slot="${i}">Importer</button></div>`;
            const p = playerById(s.playerId);
            return `<div class="slot">
              <img class="mini" src="${portraitUrl(p, 120)}" alt="">
              <div><h3>${esc(p.name)}</h3>
              <p>Saison ${s.season} · ${esc(CALENDAR[s.week]?.name ?? '')}</p>
              <p>Niveau ${s.level} · ${s.points} pts · ${s.titles} titre${s.titles > 1 ? 's' : ''} · ${fmtTime(s.playTime)}</p></div>
              <div class="slot-acts">
                <button class="btn primary" data-act="load" data-slot="${i}" data-testid="slot-load-${i}">Continuer</button>
                <button class="btn ghost small" data-act="export" data-slot="${i}">Exporter</button>
                <button class="btn ghost small danger" data-act="delete" data-slot="${i}" data-testid="slot-delete-${i}">Supprimer</button>
              </div></div>`;
          })
          .join('')}
      </div>`;
  };
  render();
  let confirmDel = -1;
  onAct(root, (act, t) => {
    app.audio.click();
    const slot = Number(t.dataset.slot);
    if (act === 'back') app.go('title');
    else if (act === 'new') app.go('new-career', slot);
    else if (act === 'load') {
      if (app.loadSlot(slot)) app.go('hub');
    } else if (act === 'delete') {
      if (confirmDel !== slot) {
        confirmDel = slot;
        t.textContent = 'Confirmer ?';
        return;
      }
      app.store.remove(slot);
      confirmDel = -1;
      render();
    } else if (act === 'export') {
      const txt = app.store.exportSlot(slot);
      if (txt && navigator.clipboard) void navigator.clipboard.writeText(txt).then(() => toast('Sauvegarde copiée dans le presse-papiers'));
    } else if (act === 'import') {
      const txt = prompt('Collez le texte de sauvegarde exporté :');
      if (!txt) return;
      const r = app.store.importSlot(slot, txt);
      toast(r.ok ? 'Sauvegarde importée' : `Import impossible : ${r.error}`);
      render();
    }
  });
  return root;
}

export function newCareerScreen(app: App, slot: number): HTMLElement {
  const root = el('div', 'screen paper new-career-screen');
  let pick = 'kev';
  let diff: Difficulty = 'normal';
  const render = (): void => {
    const p = playerById(pick);
    root.innerHTML = `
      <header class="bar"><button class="btn ghost small" data-act="back">← Retour</button><h2>Choisissez votre joueur</h2></header>
      <div class="roster">
        ${PLAYERS.map((q) => `<button class="card-p ${q.id === pick ? 'on' : ''}" data-act="pick" data-id="${q.id}" data-testid="pick-${q.id}" style="--c:${q.colors.shirt}">
          <img src="${portraitUrl(q, 160)}" alt=""><b>${esc(q.short)}</b><small>${esc(STYLE_LABELS[q.style])}</small></button>`).join('')}
      </div>
      <div class="detail">
        <img class="big-portrait" src="${portraitUrl(p, 260)}" alt="">
        <div>
          <h3>${esc(p.name)} <small>${esc(p.origin)} · ${p.lefty ? 'gaucher' : 'droitier'} · note ${overall(p.stats)}</small></h3>
          <p class="style">${esc(STYLE_LABELS[p.style])}</p>
          <p>${esc(p.bio)}</p>
          ${statBars(p.stats)}
          <p class="special">☀ <b>${esc(SPECIAL_INFO[p.special].name)}</b> : ${esc(SPECIAL_INFO[p.special].desc)}</p>
        </div>
      </div>
      <div class="diff">
        <span>Difficulté</span>
        <div class="seg">${(Object.keys(DIFF_LABEL) as Difficulty[]).map((d) => `<button class="${d === diff ? 'on' : ''}" data-act="diff" data-val="${d}" data-testid="diff-${d}">${DIFF_LABEL[d]}</button>`).join('')}</div>
      </div>
      <button class="btn primary big" data-act="start" data-testid="start-career">Entrer sur le circuit</button>`;
  };
  render();
  onAct(root, (act, t) => {
    app.audio.click();
    if (act === 'back') app.go('slots');
    else if (act === 'pick') {
      pick = t.dataset.id!;
      render();
    } else if (act === 'diff') {
      diff = t.dataset.val as Difficulty;
      render();
    } else if (act === 'start') {
      const seed = (Date.now() % 1e9) ^ (slot * 7919);
      app.startCareer(slot, newCareer(pick, diff, seed >>> 0));
      app.hubTab = 'accueil';
      app.go('hub');
    }
  });
  return root;
}
