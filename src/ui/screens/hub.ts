/** Tableau de bord de carrière : prochain tournoi, classement, calendrier, joueur, boutique, trophées. */
import type { App } from '../../game/app';
import { el, esc, onAct, toast } from '../dom';
import { portraitUrl } from '../portrait';
import { statBars } from './career';
import { CALENDAR, TIER_CUTOFF, TIER_LABEL, TIER_POINTS } from '../../career/calendar';
import { currentEvent, displayName, entryStatus, myRank, skipEvent, startEvent, DIFF_LABEL } from '../../career/career';
import { rankingOrder } from '../../career/tour';
import { GEAR, SLOT_LABEL, allocCap, allocate, buy, effectiveStats, equip, xpForLevel, MAX_LEVEL } from '../../career/progression';
import { ACHIEVEMENTS } from '../../career/achievements';
import { SPECIAL_INFO, STAT_KEYS, STAT_LABELS, STYLE_LABELS, playerById, type StatKey } from '../../data/players';
import { SURFACES, venueById } from '../../data/venues';
import { defForTour } from '../../data/tourDef';
import { YOU, type GearSlot } from '../../career/types';
import { artUrl } from '../art';

const TABS: [string, string][] = [
  ['accueil', 'Accueil'],
  ['classement', 'Classement'],
  ['calendrier', 'Calendrier'],
  ['joueur', 'Joueur'],
  ['boutique', 'Boutique'],
  ['trophees', 'Trophées'],
];

function venueBg(id: string): string {
  const url = artUrl(`court_${id}`);
  const v = venueById(id);
  return url
    ? `background-image:linear-gradient(180deg,rgba(42,29,23,.05),rgba(42,29,23,.7)),url('${url}')`
    : `background-image:linear-gradient(180deg,rgba(42,29,23,.1),rgba(42,29,23,.62)),linear-gradient(180deg,${v.pal.skyTop},${v.pal.skyLow} 40%,${v.pal.court} 41%,${v.pal.outer})`;
}

export function hubScreen(app: App): HTMLElement {
  const c = app.career!;
  const root = el('div', 'screen paper hub-screen');
  const me = playerById(c.playerId);
  const render = (): void => {
    const rank = myRank(c);
    const tab = app.hubTab;
    root.innerHTML = `
      <header class="hub-head">
        <button class="btn ghost small" data-act="menu" data-testid="hub-menu">☰ Menu</button>
        <img class="mini" src="${portraitUrl(me, 96)}" alt="">
        <div class="who"><b>${esc(me.name)}</b><small>Saison ${c.season} · N°${rank} mondial · ${c.points} pts · Niveau ${c.level}</small></div>
        <div class="coins" title="Pièces">◎ ${c.coins}</div>
      </header>
      <nav class="tabs">${TABS.map(([id, label]) => `<button class="${tab === id ? 'on' : ''}" data-act="tab" data-tab="${id}" data-testid="tab-${id}">${label}${id === 'joueur' && c.statPoints > 0 ? ` <i class="badge">${c.statPoints}</i>` : ''}</button>`).join('')}</nav>
      <section class="tab-body" data-testid="tab-body">${body(tab)}</section>`;
  };
  const body = (tab: string): string => {
    switch (tab) {
      case 'classement':
        return ranking();
      case 'calendrier':
        return calendar();
      case 'joueur':
        return player();
      case 'boutique':
        return shop();
      case 'trophees':
        return trophies();
      default:
        return home();
    }
  };
  const home = (): string => {
    const ev = currentEvent(c);
    const v = venueById(ev.venueId);
    const entry = entryStatus(c);
    const running = !!c.run;
    const pts = TIER_POINTS[ev.tier];
    const action = running
      ? `<button class="btn primary big" data-act="bracket" data-testid="play-event">Reprendre le tournoi</button>`
      : entry === 'refus'
        ? `<p class="warn">Réservée aux 8 meilleurs mondiaux : vous êtes n°${myRank(c)}.</p><button class="btn primary big" data-act="skip" data-testid="skip-event">Suivre la Couronne depuis les tribunes</button>`
        : `<button class="btn primary big" data-act="enter" data-testid="play-event">${entry === 'qualif' ? 'Jouer les qualifications' : 'Entrer dans le tableau'}</button>
           <button class="btn ghost" data-act="skip" data-testid="skip-event">Faire l’impasse</button>`;
    return `
      <div class="event-card" style="${venueBg(ev.venueId)}">
        <div class="ev-top"><span class="tier t-${ev.tier}">${TIER_LABEL[ev.tier]}</span><span>Étape ${c.week + 1}/${CALENDAR.length}</span></div>
        <h2>${esc(ev.name)}</h2>
        <p>${esc(v.name)} · ${esc(SURFACES[v.surface].name)} (${esc(SURFACES[v.surface].label.toLowerCase())})</p>
        <p class="ev-desc">${esc(v.desc)}</p>
        <p class="ev-pts">Titre : ${pts[3]} pts · Finale : ${pts[2]} · Demi : ${pts[1]} · Entrée directe : top ${TIER_CUTOFF[ev.tier]}</p>
      </div>
      <div class="actions">${action}</div>
      <div class="news"><h3>Le fil du circuit</h3>${c.news.slice(0, 8).map((n) => `<p>${esc(n)}</p>`).join('')}</div>
      <p class="muted">Difficulté : ${DIFF_LABEL[c.difficulty]}</p>`;
  };
  const ranking = (): string => {
    const rows = rankingOrder(c.tour, c.points);
    return `<table class="rank"><thead><tr><th>#</th><th>Joueur</th><th>Style</th><th>Points</th></tr></thead><tbody>
      ${rows
        .map((r, i) => {
          if (r.id === YOU) return `<tr class="you"><td>${i + 1}</td><td>${esc(me.name)} (vous)</td><td>${esc(STYLE_LABELS[me.style])}</td><td>${r.points}</td></tr>`;
          const tp = c.tour.find((p) => p.id === r.id)!;
          return `<tr><td>${i + 1}</td><td><span class="swatch" style="background:${defForTour(tp).colors.shirt}"></span>${esc(tp.name)}</td><td>${esc(STYLE_LABELS[tp.style])}</td><td>${r.points}</td></tr>`;
        })
        .join('')}</tbody></table>`;
  };
  const calendar = (): string =>
    `<ol class="calendar">${CALENDAR.map((ev, i) => {
      const res = c.results.find((r) => r.season === c.season && r.eventId === ev.id);
      const status = res ? (res.reached === 'titre' ? '🏆 Titre' : res.reached === 'absent' ? 'Absent' : res.reached === 'qualif' ? 'Qualifications' : res.reached === 'quart' ? 'Quart' : res.reached === 'demi' ? 'Demi' : 'Finale') : i === c.week ? 'En cours' : '';
      const v = venueById(ev.venueId);
      return `<li class="${i === c.week ? 'now' : i < c.week ? 'done' : ''}"><span class="tier t-${ev.tier}">${TIER_LABEL[ev.tier]}</span><b>${esc(ev.name)}</b><small>${esc(SURFACES[v.surface].name)}</small><em>${status}</em></li>`;
    }).join('')}</ol>`;
  const player = (): string => {
    const eff = effectiveStats(c);
    const need = xpForLevel(c.level);
    return `<div class="player-tab">
      <div class="lvl"><b>Niveau ${c.level}</b>${c.level < MAX_LEVEL ? `<span class="xpbar"><i style="width:${(c.xp / need) * 100}%"></i></span><small>${c.xp} / ${need} XP</small>` : '<small>Niveau maximum</small>'}</div>
      <p>${c.statPoints > 0 ? `<b>${c.statPoints} point${c.statPoints > 1 ? 's' : ''} à répartir.</b> Chaque niveau rapporte 2 points.` : 'Gagnez des matchs pour monter de niveau et améliorer vos statistiques.'}</p>
      <div class="alloc">${STAT_KEYS.map((k) => {
        const can = c.statPoints > 0 && c.alloc[k] < allocCap(c, k);
        return `<div class="st"><span>${STAT_LABELS[k]}</span><b><i style="width:${(Math.min(11, eff[k]) / 11) * 100}%"></i></b><em>${eff[k]}</em><button class="btn small" data-act="alloc" data-k="${k}" data-testid="alloc-${k}" ${can ? '' : 'disabled'}>+</button></div>`;
      }).join('')}</div>
      <p class="special">☀ ${esc(SPECIAL_INFO[me.special].name)} : ${esc(SPECIAL_INFO[me.special].desc)}</p>
      <h3>Bilan</h3>
      <p>${c.totals.wins} victoires / ${c.totals.matches} matchs · ${c.totals.titles} titres (${c.totals.majors} Majeurs, ${c.totals.crowns} Couronnes) · meilleur classement : ${c.totals.bestRank === 99 ? '–' : 'n°' + c.totals.bestRank}</p>
      <p>${c.totals.aces} aces · ${c.totals.winners} coups gagnants · ${c.totals.specials} coups signature · service le plus rapide : ${c.totals.fastestServe} km/h · plus long échange : ${c.totals.longestRally} frappes</p>
    </div>`;
  };
  const shop = (): string => {
    const slots: GearSlot[] = ['raquette', 'cordage', 'chaussures', 'poignet'];
    return `<p>Les gains des tournois servent à s’équiper. Chaque pièce améliore vos statistiques tant qu’elle est portée.</p>
      ${slots
        .map(
          (sl) => `<h3>${SLOT_LABEL[sl]}</h3><div class="gear-row">${GEAR.filter((g) => g.slot === sl)
            .map((g) => {
              const owned = c.owned.includes(g.id);
              const on = c.equipped[sl] === g.id;
              const bonus = Object.entries(g.bonus).map(([k, v]) => `+${v} ${STAT_LABELS[k as StatKey]}`).join(', ');
              return `<div class="gear ${on ? 'on' : ''}"><b>${esc(g.name)}</b><small>${esc(bonus)}</small><p>${esc(g.desc)}</p>
                ${on ? '<span class="tag">Équipé</span>' : owned ? `<button class="btn small" data-act="equip" data-id="${g.id}">Équiper</button>` : `<button class="btn small primary" data-act="buy" data-id="${g.id}" data-testid="buy-${g.id}" ${c.coins < g.price ? 'disabled' : ''}>◎ ${g.price}</button>`}</div>`;
            })
            .join('')}</div>`,
        )
        .join('')}
      <h3>Aperçu</h3>${statBars(effectiveStats(c), 11)}`;
  };
  const trophies = (): string => {
    const titles = c.results.filter((r) => r.reached === 'titre');
    return `<h3>Palmarès</h3>${titles.length ? `<ul class="titles">${titles.map((t) => `<li>🏆 ${esc(CALENDAR.find((e) => e.id === t.eventId)?.name ?? t.eventId)} <small>saison ${t.season}</small></li>`).join('')}</ul>` : '<p class="muted">Pas encore de trophée. Le premier est le plus beau.</p>'}
      <h3>Succès (${c.achievements.length}/${ACHIEVEMENTS.length})</h3>
      <div class="achs">${ACHIEVEMENTS.map((a) => `<div class="ach ${c.achievements.includes(a.id) ? 'on' : ''}"><b>${esc(a.name)}</b><small>${esc(a.desc)}</small></div>`).join('')}</div>`;
  };
  render();
  onAct(root, (act, t) => {
    app.audio.click();
    if (act === 'menu') {
      app.persist();
      app.go('title');
    } else if (act === 'tab') {
      app.hubTab = t.dataset.tab!;
      render();
    } else if (act === 'enter') {
      startEvent(c);
      app.persist();
      app.go('bracket');
    } else if (act === 'bracket') app.go('bracket');
    else if (act === 'skip') {
      skipEvent(c);
      app.persist();
      render();
    } else if (act === 'alloc') {
      allocate(c, t.dataset.k as StatKey);
      app.persist();
      render();
    } else if (act === 'buy') {
      const r = buy(c, t.dataset.id!);
      toast(r.ok ? 'Équipement acheté et équipé' : r.why!);
      app.persist();
      render();
    } else if (act === 'equip') {
      equip(c, t.dataset.id!);
      app.persist();
      render();
    }
  });
  void displayName;
  return root;
}
