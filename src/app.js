// Affichage et gestes. Toute la logique est dans engine.js et draft.js.

import { BRAWLERS, BY_ID } from './data/brawlers.js';
import { TAGS } from './data/tags.js';
import { MODES, MAPS, MAP_BY_ID, RANKED_SEASON } from './data/maps.js';
import {
  createDraft, enter, startPicks, undo, turn, taken, picksLeft, MAX_BANS,
} from './draft.js';
import { scorePick, scoreBan, teamGaps, matchup } from './engine.js';
import { serialize, loadDraft, placeholderId, onlyListed, keepPrevious } from './store.js';
import { filterByName } from './search.js';

const STORAGE_KEY = 'aide-draft:v1';
const PAGE = 8;
// Un second appui dans ce délai est un double appui, pas un nouveau choix.
const DOUBLE_TAP_MS = 300;
const KNOWN = {
  brawlerIds: new Set(BY_ID.keys()),
  mapIds: new Set(MAP_BY_ID.keys()),
  mapModes: new Map(MAPS.map((m) => [m.id, m.mode])),
};
const ALPHABETICAL = [...BRAWLERS].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
const MODE_BY_ID = new Map(MODES.map((m) => [m.id, m]));
const SIDE_NAME = { us: 'Nous', them: 'Eux' };

const state = {
  setup: { mode: 'gemGrab', mapId: 'gemGrab-hardrockmine', firstPick: 'us' },
  draft: null,
  previous: null,
  query: '',
  open: new Set(),
  limit: PAGE,
  landed: null,
  lastCommit: 0,
};

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1).replace('.', ',')}`;

/** Fiche d'un brawler, ou fiche neutre pour un brawler absent de la liste. */
function sheet(id) {
  if (BY_ID.has(id)) return BY_ID.get(id);
  const n = id.split('-')[1];
  return { id, name: `Inconnu ${n}`, cls: 'Hors liste', hp: 3, range: 3, dmg: 3, tags: [], note: 'Brawler absent de la liste : il bloque sa place, mais aucun duel n’est calculé contre lui.', check: false };
}

// ——— Sauvegarde ————————————————————————————————————————————————————————

const snapshot = () => ({
  setup: state.setup,
  draft: state.draft ? serialize(state.draft) : null,
  previous: state.previous ? serialize(state.previous) : null,
});

function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot())); } catch { /* stockage indisponible : on continue sans */ }
}

function restore(data) {
  let saved = data && (data.setup || data.draft) ? data : null;
  if (!saved) {
    try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch { saved = null; }
  }
  if (!saved || typeof saved !== 'object') return;
  const s = saved.setup;
  if (s && MAP_BY_ID.has(s.mapId) && MAP_BY_ID.get(s.mapId).mode === s.mode && ['us', 'them'].includes(s.firstPick)) {
    state.setup = { mode: s.mode, mapId: s.mapId, firstPick: s.firstPick };
  }
  state.draft = saved.draft ? loadDraft(saved.draft, KNOWN) : null;
  state.previous = saved.previous ? loadDraft(saved.previous, KNOWN) : null;
}

// ——— Calculs ———————————————————————————————————————————————————————————

/** Les fiches d'une équipe qui comptent dans les calculs (sans les brawlers hors liste). */
const squad = (ids) => onlyListed(ids).map(sheet);

const context = (mapId) => ({ mode: MAP_BY_ID.get(mapId).mode, map: MAP_BY_ID.get(mapId) });

function pool(d) {
  const used = taken(d);
  return BRAWLERS.filter((b) => !used.has(b.id));
}

function ranking(d) {
  const ctx = context(d.mapId);
  if (d.phase === 'bans') return scoreBan({ ctx, pool: pool(d) });
  const side = turn(d);
  if (!side) return [];
  const foe = side === 'us' ? 'them' : 'us';
  return scorePick({
    ctx, pool: pool(d), allies: squad(d[side]), enemies: squad(d[foe]), enemyPicksLeft: picksLeft(d, foe),
  });
}

// ——— Réglages ——————————————————————————————————————————————————————————

const mapHint = (m) => {
  const shape = ['fermée', 'mixte', 'ouverte'][m.open];
  const extra = [m.walls === 2 && 'murs', m.bushes === 2 && 'buissons'].filter(Boolean).join(', ');
  return extra ? `${shape} · ${extra}` : shape;
};

function renderSetup() {
  const { mode, mapId, firstPick } = state.setup;
  $('choix-mode').innerHTML = MODES.map((m) => `
    <button type="button" class="chip" role="radio" aria-checked="${m.id === mode}" data-act="mode" data-id="${m.id}">${esc(m.name)}</button>`).join('');

  const maps = MAPS.filter((m) => m.mode === mode);
  const chip = (m) => `
    <button type="button" class="chip" role="radio" aria-checked="${m.id === mapId}" data-act="map" data-id="${m.id}">
      ${esc(m.name)}${m.generic ? '' : `<small>${esc(mapHint(m))}</small>`}
    </button>`;
  const group = (title, list) => (list.length ? `<p class="chip-sep">${esc(title)}</p>${list.map(chip).join('')}` : '');
  $('choix-carte').innerHTML = group(`Rotation classée · ${RANKED_SEASON}`, maps.filter((m) => m.ranked))
    + group('Par profil, si la carte n’est pas listée', maps.filter((m) => m.generic))
    + group('Autres cartes', maps.filter((m) => !m.generic && !m.ranked));

  $('choix-premier').innerHTML = ['us', 'them'].map((side) => `
    <button type="button" role="radio" aria-checked="${side === firstPick}" data-act="first" data-id="${side}">${SIDE_NAME[side]}</button>`).join('');

  const top = scorePick({ ctx: context(mapId), allies: [], enemies: [], pool: BRAWLERS, enemyPicksLeft: 3 }).slice(0, 5);
  $('apercu').innerHTML = top.map((r, i) => `
    <li><span class="n">${i + 1}</span><span class="name">${esc(r.brawler.name)}</span><span class="why">${esc((r.reasons.find((x) => x.pts > 0) ?? r.reasons[0]).text)}</span></li>`).join('');
  $('reprendre').hidden = !state.previous;
}

// ——— Draft —————————————————————————————————————————————————————————————

function renderBoard(d) {
  const map = MAP_BY_ID.get(d.mapId);
  const side = turn(d);
  const team = (key) => {
    const slots = [0, 1, 2].map((i) => {
      const id = d[key][i];
      const next = side === key && i === d[key].length;
      const cls = ['slot', id && 'filled', next && 'next', id && id === state.landed && 'landed'].filter(Boolean).join(' ');
      return `<span class="${cls}">${id ? esc(sheet(id).name) : ''}</span>`;
    }).join('');
    return `<div class="team ${key}"><span class="team-label">${SIDE_NAME[key]}</span>${slots}</div>`;
  };
  const bans = d.bans.length ? d.bans.map((id) => `<s>${esc(sheet(id).name)}</s>`).join(', ') : 'aucun';
  $('tableau').innerHTML = `
    <div class="board-top">
      <span class="where">${esc(MODE_BY_ID.get(d.mode).name)} · ${esc(map.name)}</span>
      <button type="button" class="undo" data-act="undo" ${d.log.length ? '' : 'disabled'}>Annuler le dernier</button>
    </div>
    ${team('us')}${team('them')}
    <p class="bans"><b>Bans</b> ${bans}</p>`;
}

function renderTurn(d) {
  const side = turn(d);
  let html;
  if (d.phase === 'bans') {
    html = `
      <div class="turn-text">
        <span class="turn-who">Bans ${d.bans.length}/${MAX_BANS}</span>
        <span class="turn-sub">Touche chaque brawler banni, des deux équipes.</span>
      </div>
      <button type="button" class="go" data-act="start">${d.bans.length ? 'Bans terminés' : 'Aucun ban'}</button>`;
  } else if (side) {
    const n = d.us.length + d.them.length + 1;
    html = `
      <div class="turn-text">
        <span class="turn-who ${side}">${side === 'us' ? 'À nous de choisir' : 'À eux de choisir'}</span>
        <span class="turn-sub">Pick ${n} sur 6 · ${side === 'us' ? 'touche le brawler que ton équipe prend' : "touche le brawler qu'ils prennent"}</span>
      </div>`;
  } else {
    html = '<div class="turn-text"><span class="turn-who">Draft terminée</span></div>';
  }
  $('tour').innerHTML = html;
}

const reasonLine = (r) => `
  <span class="reason ${r.pts > 0 ? 'plus' : r.pts < 0 ? 'minus' : 'zero'}"><span class="pts">${r.pts === 0 ? '=' : fmt(r.pts)}</span><span>${esc(r.text)}</span></span>`;

const pips = (n) => `<span class="pips" aria-hidden="true">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;
const HP = ['', 'très fragile', 'fragile', 'moyen', 'solide', 'tank'];
const RANGE = ['', 'mêlée', 'courte', 'moyenne', 'longue', 'très longue'];
const DMG = ['', 'faibles', 'modestes', 'corrects', 'élevés', 'énormes'];

function detail(r) {
  const b = r.brawler;
  return `
    <div class="detail">
      <div class="reasons">${r.reasons.map(reasonLine).join('')}</div>
      <p class="note">${esc(b.note)}</p>
      <dl class="stats">
        <dt>PV</dt><dd>${pips(b.hp)} ${HP[b.hp]}</dd>
        <dt>Portée</dt><dd>${pips(b.range)} ${RANGE[b.range]}</dd>
        <dt>Dégâts</dt><dd>${pips(b.dmg)} ${DMG[b.dmg]}</dd>
      </dl>
      ${b.tags.length ? `<ul class="taglist">${b.tags.map((t) => `<li>${esc(TAGS[t])}</li>`).join('')}</ul>` : ''}
    </div>`;
}

function renderRanking(d, ranked) {
  const side = turn(d);
  const title = d.phase === 'bans' ? 'À bannir en priorité'
    : side === 'us' ? 'Meilleurs choix pour nous'
      : side === 'them' ? 'Ce qu’ils risquent de prendre' : '';
  $('titre-classement').textContent = title;
  $('titre-classement').parentElement.hidden = d.phase === 'done';
  if (d.phase === 'done') return;

  const shown = ranked.slice(0, state.limit);
  const best = Math.max(1, ...shown.map((r) => r.score));
  const verb = d.phase === 'bans' ? 'Bannir' : 'Choisir';
  $('classement').innerHTML = shown.map((r, i) => {
    const b = r.brawler;
    const open = state.open.has(b.id);
    return `
      <li class="row">
        <div class="row-head">
          <button type="button" class="row-main" data-act="take" data-src="rank" data-id="${b.id}">
            <span class="rank"><span class="visually-hidden">${verb} le numéro </span>${i + 1}</span>
            <span class="who"><span class="name">${esc(b.name)}</span><span class="cls">${esc(b.cls)}</span>${b.check ? '<span class="flag">à vérifier</span>' : ''}</span>
            <span class="score">${fmt(r.score)}</span>
            <span class="bar"><i style="width:${Math.max(0, Math.min(100, (r.score / best) * 100)).toFixed(0)}%"></i></span>
            ${open ? '' : `<span class="reasons">${r.reasons.slice(0, 3).map(reasonLine).join('')}</span>`}
          </button>
          <button type="button" class="row-info" data-act="info" data-id="${b.id}" aria-expanded="${open}">Fiche<span class="visually-hidden"> de ${esc(b.name)}</span></button>
        </div>
        ${open ? detail(r) : ''}
      </li>`;
  }).join('');
  $('voir-plus').hidden = state.limit >= ranked.length;
}

function renderGaps(d) {
  const box = $('manques');
  box.hidden = d.phase === 'bans' || d.us.length === 0;
  if (box.hidden) return;
  const gaps = teamGaps(squad(d.us), squad(d.them), context(d.mapId));
  box.innerHTML = `
    <h2>Ce qui manque à notre équipe</h2>
    ${gaps.length ? `<ul>${gaps.map((g) => `<li>${esc(g.text)}</li>`).join('')}</ul>` : '<p class="ok">Rien de marquant : la composition est équilibrée.</p>'}`;
}

function renderVerdict(d) {
  const box = $('bilan');
  box.hidden = d.phase !== 'done';
  if (box.hidden) return;
  const ctx = context(d.mapId);
  const them = squad(d.them);
  let total = 0;
  const duels = squad(d.us).map((b) => {
    const reasons = them.flatMap((e) => matchup(b, e, ctx).reasons).sort((x, y) => Math.abs(y.pts) - Math.abs(x.pts));
    const score = reasons.reduce((s, r) => s + r.pts, 0);
    total += score;
    return `
      <div class="duel">
        <h3><span>${esc(b.name)}</span><span>${fmt(score)}</span></h3>
        <div class="reasons">${reasons.length ? reasons.slice(0, 4).map(reasonLine).join('') : reasonLine({ pts: 0, text: 'Aucun duel marqué face à leur équipe' })}</div>
      </div>`;
  }).join('');
  const lead = total > 1.5 ? ['us', 'Avantage pour nous'] : total < -1.5 ? ['them', 'Avantage pour eux'] : ['', 'Draft équilibrée'];
  box.innerHTML = `
    <h2>Bilan des duels${onlyListed([...d.us, ...d.them]).length < 6 ? ' · brawlers hors liste non comptés' : ''}</h2>
    <p class="headline ${lead[0]}">${lead[1]} <span>${fmt(total)}</span></p>
    ${duels}`;
}

const OTHER_TILE = '<button type="button" class="tile other" data-act="other">Un brawler absent de la liste</button>';

function tiles(d, list, src) {
  const mark = new Map([...d.bans.map((id) => [id, 'banned']), ...d.us.map((id) => [id, 'us']), ...d.them.map((id) => [id, 'them'])]);
  return list.map((b) => {
    const m = mark.get(b.id);
    return `<button type="button" class="tile ${m ?? ''}" data-act="take" data-src="${src}" data-id="${b.id}" ${m ? 'disabled' : ''}>${esc(b.name)}</button>`;
  }).join('');
}

/** Résultats de la recherche, juste sous le tour en cours : la saisie la plus rapide. */
function renderResults(d) {
  const box = $('resultats');
  box.hidden = !state.query.trim();
  if (box.hidden) return;
  const found = filterByName(ALPHABETICAL, state.query);
  box.innerHTML = (found.length ? tiles(d, found, 'search') : '<p class="empty">Aucun brawler ne porte ce nom.</p>') + OTHER_TILE;
}

function renderGrid(d) {
  $('grille').innerHTML = tiles(d, ALPHABETICAL, 'grid') + OTHER_TILE;
}

function render() {
  const d = state.draft;
  $('ecran-reglages').hidden = Boolean(d);
  $('ecran-draft').hidden = !d;
  if (!d) { renderSetup(); return; }
  const ranked = ranking(d);
  renderBoard(d);
  renderTurn(d);
  renderRanking(d, ranked);
  renderGaps(d);
  renderVerdict(d);
  $('tous').hidden = d.phase === 'done';
  $('saisie').hidden = d.phase === 'done';
  renderResults(d);
  renderGrid(d);
  $('nouvelle').classList.toggle('cta', d.phase === 'done');
  $('nouvelle').classList.toggle('ghost', d.phase !== 'done');
}

// ——— Gestes ————————————————————————————————————————————————————————————

function commit(next, { keepScroll = false } = {}) {
  if (next === state.draft) return;
  const before = state.draft;
  state.lastCommit = performance.now();
  state.draft = next;
  state.open.clear();
  state.limit = PAGE;
  state.query = '';
  $('recherche').value = '';
  const grew = next && before && next.log.length > before.log.length ? next.log[next.log.length - 1] : null;
  state.landed = grew && grew.t === 'pick' ? grew.id : null;
  save();
  render();
  if (!keepScroll) window.scrollTo(0, 0);
  // Le rendu remplace les boutons : on rend le focus à l'annonce du tour.
  if (next && document.activeElement === document.body) $('tour').focus({ preventScroll: true });
}

function take(id, el) {
  const d = state.draft;
  const src = el?.dataset.src;
  // Plusieurs bans d'affilée depuis la grille : on reste où l'on est.
  commit(enter(d, id), { keepScroll: src === 'grid' && d.phase === 'bans' && d.bans.length < MAX_BANS - 1 });
  // Depuis la recherche, le clavier reste ouvert pour la saisie suivante.
  if (src === 'search' && state.draft.phase !== 'done') $('recherche').focus();
}

function nextPlaceholder(d) {
  let n = 1;
  while (taken(d).has(placeholderId(n))) n += 1;
  return placeholderId(n);
}

const ACTIONS = {
  mode: (id) => {
    const first = MAPS.find((m) => m.mode === id && m.ranked) ?? MAP_BY_ID.get(`${id}-mixed`);
    state.setup = { ...state.setup, mode: id, mapId: first.id };
    save();
    render();
  },
  map: (id) => { state.setup = { ...state.setup, mapId: id }; save(); render(); },
  first: (id) => { state.setup = { ...state.setup, firstPick: id }; save(); render(); },
  take,
  other: (_, el) => take(nextPlaceholder(state.draft), el),
  start: () => commit(startPicks(state.draft)),
  undo: () => commit(undo(state.draft)),
  info: (id) => {
    if (!state.open.delete(id)) state.open.add(id);
    render();
    document.querySelector(`.row-info[data-id="${id}"]`)?.focus();
  },
};

const CHANGES_DRAFT = new Set(['take', 'other', 'start', 'undo']);

function start(data) {
  restore(data);
  document.addEventListener('click', (event) => {
    const el = event.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const act = el.dataset.act;
    if (CHANGES_DRAFT.has(act) && performance.now() - state.lastCommit < DOUBLE_TAP_MS) return;
    ACTIONS[act]?.(el.dataset.id, el);
  });
  // Groupes de choix : les flèches passent au choix voisin, comme des boutons radio.
  document.addEventListener('keydown', (event) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    const group = event.target.closest?.('[role="radiogroup"]');
    if (!step || !group) return;
    const radios = [...group.querySelectorAll('[role="radio"]')];
    const target = radios[(radios.indexOf(event.target) + step + radios.length) % radios.length];
    event.preventDefault();
    ACTIONS[target.dataset.act](target.dataset.id);
    document.querySelector(`#${group.id} [data-id="${target.dataset.id}"]`)?.focus();
  });
  $('commencer').addEventListener('click', () => commit(createDraft(state.setup)));
  $('nouvelle').addEventListener('click', () => { state.previous = keepPrevious(state.previous, state.draft); commit(null); });
  $('reprendre').addEventListener('click', () => commit(state.previous));
  $('voir-plus').addEventListener('click', () => { state.limit += 12; render(); });
  $('recherche').addEventListener('input', (event) => { state.query = event.target.value; renderResults(state.draft); });
  render();
}

const hot = window.claude?.hot;
hot?.snapshot?.(snapshot);
if (hot?.ready) hot.ready(start); else start(hot?.data ?? {});
