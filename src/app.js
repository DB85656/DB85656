// Affichage et gestes. Toute la logique est dans engine.js et draft.js.

import { BRAWLERS, BY_ID } from './data/brawlers.js';
import { STATS_DATE } from './data/stats.js';
import { TIER_LIST } from './data/tierlist.js';
import { TAGS, FX } from './data/tags.js';
import { MODES, MAPS, MAP_BY_ID, RANKED_SEASON } from './data/maps.js';
import {
  createDraft, enter, startPicks, undo, turn, taken, picksLeft, streak, MAX_BANS,
} from './draft.js';
import { scorePick, scoreBan, teamGaps, verdict, day } from './engine.js';
import { anticipate, bestPair, forecast } from './plan.js';
import { loadout } from './loadout.js';
import { update, loadHistory, summary, report, notes, toggleWrong, MAX_ENTRIES } from './history.js';
import { scopeFilter, nextScope, lowerFirst } from './scope.js';
import { merge, mirror, readStore } from './sync.js';
import { serialize, loadDraft, loadPool, placeholderId, onlyListed, keepPrevious } from './store.js';
import { filterByName } from './search.js';
import { TIERS, parseTiers, loadTiers, saveTiers, place, counts } from './tiers.js';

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

// La tier list de départ, tant que le joueur n'a pas modifié la sienne.
const STARTING_TIERS = parseTiers(TIER_LIST.text, BRAWLERS).tiers;

const state = {
  setup: { mode: 'gemGrab', mapId: 'gemGrab-hardrockmine', firstPick: 'us' },
  draft: null,
  previous: null,
  query: '',
  open: new Set(),
  // Mes brawlers, et si le classement de nos picks s'y limite : 'auto', 'mine' ou 'all'.
  pool: new Set(),
  scope: 'auto',
  // La tier list (id → niveau), le jour où je l'ai modifiée (null : celle de départ),
  // et le niveau que je distribue.
  tiers: STARTING_TIERS,
  tiersAt: null,
  pen: 'S',
  tiersNote: '',
  // Notes de la draft en cours et de la précédente : début, résultat, conseils signalés.
  meta: null,
  previousMeta: null,
  history: [],
  journalOpen: false,
  confirmClear: false,
  limit: PAGE,
  landed: null,
  lastCommit: 0,
  lastResult: 0,
};

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BRAWLER_NAMES = BRAWLERS.map((b) => b.name);
const lower = (s) => lowerFirst(s, BRAWLER_NAMES);
const fmt = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1).replace('.', ',')}`;

/** Fiche d'un brawler, ou fiche neutre pour un brawler absent de la liste. */
function sheet(id) {
  if (BY_ID.has(id)) return BY_ID.get(id);
  const n = id.split('-')[1];
  return { id, name: n ? `Inconnu ${n}` : id, cls: 'Hors liste', hp: 3, range: 3, dmg: 3, tags: [], note: 'Brawler absent de la liste : il bloque sa place, mais aucun duel n’est calculé contre lui.', check: false };
}

// ——— Sauvegarde ————————————————————————————————————————————————————————

const snapshot = () => ({
  setup: state.setup,
  draft: state.draft ? serialize(state.draft) : null,
  previous: state.previous ? serialize(state.previous) : null,
  meta: state.meta,
  previousMeta: state.previousMeta,
  pool: JSON.stringify([...state.pool]),
  scope: state.scope,
  tiers: state.tiersAt ? saveTiers({ at: state.tiersAt, tiers: state.tiers }) : null,
  history: JSON.stringify(state.history),
});

function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot())); } catch { /* stockage indisponible : on continue sans */ }
  push();
}

// ——— Copie du journal dans le magasin de la page ————————————————————————

// Le magasin, ce qu'il détient déjà, et si une recopie est en cours.
const cloud = { db: null, stored: new Map(), busy: false, again: false };

/** Recopie le journal dans le magasin ; une seule recopie à la fois. */
async function push() {
  if (!cloud.db) return;
  if (cloud.busy) { cloud.again = true; return; }
  cloud.busy = true;
  do {
    cloud.again = false;
    await mirror(cloud.db, cloud.stored, state.history);
  } while (cloud.again);
  cloud.busy = false;
}

/** Branche le magasin quand la page en a un, et y reprend les drafts notées ailleurs. */
async function connect() {
  try {
    const db = await window.claude?.use?.('db');
    if (!db) return;
    const { entries, stored } = await readStore(db);
    cloud.db = db;
    cloud.stored = stored;
    state.history = merge(state.history, loadHistory(JSON.stringify(entries), KNOWN), MAX_ENTRIES);
    save();
    if (!state.draft) renderJournal();
  } catch { /* magasin indisponible : le journal reste dans le navigateur */ }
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
  state.meta = state.draft ? notes(saved.meta, Date.now()) : null;
  // Une sauvegarde d'avant le journal n'a pas de notes : chaque draft reçoit son propre instant.
  state.previousMeta = state.previous ? notes(saved.previousMeta, Date.now() - 1) : null;
  state.pool = new Set(loadPool(saved.pool, KNOWN.brawlerIds));
  // Les sauvegardes d'avant notaient seulement « mes brawlers » ou « tous ».
  state.scope = ['auto', 'mine', 'all'].includes(saved.scope) ? saved.scope : saved.mine === false ? 'all' : 'auto';
  state.history = loadHistory(saved.history, KNOWN);
  const mine = loadTiers(saved.tiers, KNOWN.brawlerIds);
  if (mine.at) { state.tiers = mine.tiers; state.tiersAt = mine.at; }
}

// ——— Calculs ———————————————————————————————————————————————————————————

/** Les fiches d'une équipe qui comptent dans les calculs (sans les brawlers hors liste). */
const squad = (ids) => onlyListed(ids).map(sheet);

const context = (mapId) => ({ mode: MAP_BY_ID.get(mapId).mode, map: MAP_BY_ID.get(mapId), tiers: state.tiers });

function pool(d) {
  const used = taken(d);
  return BRAWLERS.filter((b) => !used.has(b.id));
}

/** Le filtre « mes brawlers » pour nos picks dans l'état `d`. */
const mineFilter = (d, free) => scopeFilter({ scope: state.scope, mine: state.pool, us: d.us, free });

/** Notre classement quand c'est à nous de choisir dans l'état `d` ; `everyone` : sans le filtre « mes brawlers ». */
function ourRanking(d, { everyone = false } = {}) {
  const free = pool(d);
  const may = everyone ? { allow: () => true } : mineFilter(d, free);
  const theirLeft = picksLeft(d, 'them');
  const args = { ctx: context(d.mapId), pool: free, allies: squad(d.us), enemies: squad(d.them) };
  const base = scorePick({ ...args, enemyPicksLeft: theirLeft }).filter((e) => may.allow(e.brawler));
  return { ranked: theirLeft > 0 ? anticipate({ ...args, ranked: base }) : base, may };
}

/** Le duo conseillé quand deux de nos picks se suivent dans l'état `d`. */
const duoFor = (d, ranked = ourRanking(d).ranked) => bestPair({ ranked, next: (b) => ourRanking(enter(d, b.id)).ranked });

/**
 * Tout ce que la page affiche pour l'état `d` : classement, duo, réponses prêtes.
 * Le duo et les réponses sont lus dans le classement de l'état suivant : ce
 * que la page annonce est ce qu'elle montrera au geste d'après.
 */
function analyse(d) {
  const ctx = context(d.mapId);
  const free = pool(d);
  if (d.phase === 'bans') {
    // Avec le premier pick, le brawler à garder est celui que notre classement mettra en tête.
    const prize = d.firstPick === 'us' ? ourRanking(startPicks(d)).ranked[0]?.brawler.id ?? null : undefined;
    return { ranked: scoreBan({ ctx, pool: free, firstPick: d.firstPick, prize }) };
  }
  const side = turn(d);
  if (!side) return { ranked: [] };

  if (side === 'them') {
    const ranked = scorePick({ ctx, pool: free, allies: squad(d.them), enemies: squad(d.us), enemyPicksLeft: picksLeft(d, 'us') });
    // Une réponse n'est prête que si notre tour suit aussitôt leur pick ; si
    // deux de nos picks suivent, c'est le duo que la page annoncera alors.
    const ours = (b) => { const after = enter(d, b.id); return turn(after) === 'us' ? after : null; };
    const ready = forecast({
      likely: ranked.slice(0, 3),
      rank: (b) => { const after = ours(b); return after ? ourRanking(after).ranked : []; },
      pair: (b) => { const after = ours(b); return after && streak(after) === 2 ? duoFor(after) : null; },
    }).filter((line) => line.answer);
    return { ranked, answers: new Map(ready.map((line) => [line.pick.brawler.id, line])), may: ready.length ? mineFilter(d, free) : null };
  }

  const { ranked, may } = ourRanking(d);
  return { ranked, duo: streak(d) === 2 ? duoFor(d, ranked) : null, may };
}

// Le calcul ne change que si la draft, le filtre, ma liste ou ma tier list changent.
let cached = { key: null, value: null };
function analysis(d) {
  const key = [d, state.scope, state.pool, state.tiers];
  if (!cached.key || key.some((k, i) => k !== cached.key[i])) cached = { key, value: analyse(d) };
  return cached.value;
}

const balance = (d) => verdict({ ctx: context(d.mapId), us: squad(d.us), them: squad(d.them) });

/** Tient le journal à jour : une draft y entre une fois terminée, ou dès qu'un conseil est signalé. */
function journalise() {
  const d = state.draft;
  if (!d || !state.meta) return;
  const edge = d.phase === 'done' ? Math.round(balance(d).total * 100) / 100 : null;
  state.history = update(state.history, d, state.meta, edge);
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
  renderPool();
  renderTiers();
  renderJournal();
  $('source').textContent = `Chiffres (PV, portée, dégâts, gadgets, pouvoirs stars, buffies) et équilibrages relevés sur le wiki Brawl Stars le ${STATS_DATE.split('-').reverse().join('/')}, au niveau 1.`;
}

function renderPool() {
  const n = state.pool.size;
  $('resume-pool').textContent = n ? `${n} brawler${n > 1 ? 's' : ''} coché${n > 1 ? 's' : ''}` : 'Aucun coché : tous les brawlers sont proposés';
  $('choix-pool').innerHTML = ALPHABETICAL.map((b) => `
    <button type="button" class="tile" aria-pressed="${state.pool.has(b.id)}" data-act="mine" data-id="${b.id}">${esc(b.name)}</button>`).join('');
  $('pool-vide').hidden = n === 0;
}

// Le dernier équilibrage connu des données : une tier list plus ancienne est à revoir.
const LAST_PATCH = BRAWLERS.map((b) => b.stats?.patch?.date ?? '').sort().at(-1) || null;
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function renderTiers() {
  const n = state.tiers.size;
  const whose = state.tiersAt ? `Modifiée le ${day(state.tiersAt)}` : TIER_LIST.source;
  $('resume-tiers').textContent = n
    ? `${whose} : ${counts(state.tiers).map(([t, k]) => `${k} ${t}`).join(', ')}`
    : 'Aucune : l’outil s’en tient aux capacités, aux patchs et aux buffies';
  $('choix-niveau').innerHTML = TIERS.map((t) => `
    <button type="button" role="radio" aria-checked="${t === state.pen}" data-act="pen" data-id="${t}">${t}</button>`).join('');
  $('choix-tiers').innerHTML = ALPHABETICAL.map((b) => {
    const t = state.tiers.get(b.id);
    return `<button type="button" class="tile tiered" data-tier="${t ?? ''}" data-act="tier" data-id="${b.id}">${esc(b.name)}<span class="tier-mark">${t ?? '·'}<span class="visually-hidden">${t ? ` : tier ${t}` : ' : non placé'}</span></span></button>`;
  }).join('');
  const stale = n > 0 && LAST_PATCH && (state.tiersAt ?? TIER_LIST.at) < LAST_PATCH;
  $('retour-tiers').textContent = [stale ? `Un équilibrage est passé le ${day(LAST_PATCH)}, après cette tier list : pense à la revoir.` : '', state.tiersNote].filter(Boolean).join(' ');
  $('tiers-vide').hidden = n === 0;
  $('tiers-depart').hidden = !state.tiersAt;
}

/** Remplace ma tier list et la date du jour, puis redessine les réglages. */
function setTiers(tiers, note = '') {
  state.tiers = tiers;
  state.tiersAt = today();
  state.tiersNote = note;
  save();
  render();
}

const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;
const NAMES = {
  name: (id) => sheet(id).name,
  map: (id) => MAP_BY_ID.get(id)?.name ?? id,
  mode: (id) => MODE_BY_ID.get(id)?.name ?? id,
};

function renderJournal() {
  const s = summary(state.history);
  const box = $('journal-corps');
  const copy = cloud.db ? '<p class="hint">Une copie du journal est enregistrée avec cette page : Claude peut la lire quand tu le lui demandes.</p>' : '';
  if (s.drafts === 0) {
    box.innerHTML = `<p class="hint">Aucune draft terminée pour l’instant. À la fin d’une draft, note le résultat du match : le journal dira si les conseils tiennent sur tes vraies parties.</p>${copy}`;
    return;
  }
  const line = (label, r) => (r.wins + r.losses ? `<li>${label} : ${plural(r.wins, 'victoire')}, ${plural(r.losses, 'défaite')}</li>` : '');
  box.innerHTML = `
    <p class="journal-total">${plural(s.drafts, 'draft')} · ${plural(s.wins, 'victoire')}, ${plural(s.losses, 'défaite')}</p>
    <ul class="journal-lines">
      ${line('Quand le bilan nous donnait l’avantage', s.ahead)}
      ${line('Quand il le donnait à l’adversaire', s.behind)}
      ${s.followed.of ? `<li>Nos picks pris dans le top 5 de l’outil : ${s.followed.top} sur ${s.followed.of}</li>` : ''}
      ${s.flagged ? `<li>${plural(s.flagged, 'conseil')} signalé${s.flagged > 1 ? 's' : ''} comme faux</li>` : ''}
    </ul>
    <p class="hint">Un match se gagne aussi manette en main : le résultat ne juge pas la draft à lui seul, et les conseils ne sont pas réglés dessus.</p>
    ${copy}
    <button type="button" class="ghost" data-act="journal-open" aria-expanded="${state.journalOpen}">${state.journalOpen ? 'Masquer le journal' : 'Voir le journal à copier'}</button>
    ${state.journalOpen ? `
      <p class="hint">Colle ce texte dans la conversation pour faire ajuster les règles sur tes parties.</p>
      <textarea id="journal-texte" readonly rows="10" aria-label="Journal des drafts">${esc(report(state.history, NAMES))}</textarea>
      <div class="journal-actions">
        <button type="button" class="ghost" data-act="journal-copy" id="journal-copier">Copier</button>
        <button type="button" class="ghost danger" data-act="journal-clear">${state.confirmClear ? 'Confirmer : tout effacer' : 'Vider le journal'}</button>
      </div>` : ''}`;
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

const num = (n) => String(n).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** Les vrais chiffres du brawler, quand ils ont été relevés. */
function numbers(b) {
  const st = b.stats;
  if (!st) return '';
  const parts = [
    st.hp && `${num(st.hp)} PV`,
    st.range && `portée ${num(st.range)} cases`,
    st.hit && `attaque ${st.hits > 1 && st.hits <= 12 ? `${st.hits} × ` : ''}${st.hitMax ? `${num(Math.min(st.hit, st.hitMax))} à ${num(Math.max(st.hit, st.hitMax))}` : num(st.hit)}`,
    st.reload && `recharge ${num(st.reload)} s`,
  ].filter(Boolean);
  return `<p class="numbers">${parts.join(' · ')}</p>`;
}

/** Ce que le dernier équilibrage a changé pour ce brawler : le texte du wiki, en anglais. */
function patchNotes(b) {
  const p = b.stats?.patch;
  if (!p) return '';
  const more = p.buffs + p.nerfs - p.notes.length;
  return `
    <p class="patch-title">Équilibrage du ${day(p.date)}</p>
    <ul class="patch" lang="en">
      ${p.notes.map((n) => `<li class="${n.kind === 'buff' ? 'plus' : 'minus'}"><span class="pts">${n.kind === 'buff' ? 'Buff' : 'Nerf'}</span><span>${esc(n.text)}</span></li>`).join('')}
    </ul>
    ${more > 0 ? `<p class="hint">Et ${more} autre${more > 1 ? 's' : ''} changement${more > 1 ? 's' : ''}.</p>` : ''}`;
}

/**
 * Gadgets et pouvoirs stars. Avec `advise` (un brawler que notre équipe peut
 * prendre), celui qui répond le mieux à `foes` est conseillé.
 */
function kit(b, foes, ctx, advise) {
  const out = loadout(b, foes, ctx);
  if (!out) return '';
  // Le texte du Buffie d'une option, tel que le wiki le donne.
  const buffieOf = (name) => [...(b.stats.gadgets ?? []), ...(b.stats.starPowers ?? [])].find((o) => o.name === name)?.buffie?.text ?? '';
  const line = (label, choice) => (choice.options.length ? `
    <div class="kit-line">
      <dt>${label}</dt>
      <dd>
        ${choice.options.map((o) => `<span class="opt ${advise && o.name === choice.pick ? 'best' : ''}">${esc(o.name)}${o.fx.length ? `<small>${o.fx.map((f) => FX[f]).join(', ')}</small>` : ''}${buffieOf(o.name) ? `<small class="buffie" lang="en"><b lang="fr">Buffie</b> ${esc(buffieOf(o.name))}</small>` : ''}</span>`).join('')}
        ${advise && choice.pick ? `<em>Prends ${esc(choice.pick)} : ${esc(choice.why)}.</em>` : ''}
      </dd>
    </div>` : '');
  return `<dl class="kit">${line('Gadget', out.gadget)}${line('Pouvoir star', out.starPower)}</dl>`;
}

function detail(r, d) {
  const b = r.brawler;
  const side = turn(d);
  const kind = d.phase === 'bans' ? 'ban' : 'pick';
  const flagged = state.meta?.wrong.some((w) => w.id === b.id && w.kind === kind);
  // L'équipement ne se conseille que pour un brawler que notre équipe peut prendre.
  const ours = d.phase !== 'bans' && side === 'us';
  return `
    <div class="detail">
      <div class="reasons">${r.reasons.map(reasonLine).join('')}</div>
      <p class="note">${esc(b.note)}</p>
      <dl class="stats">
        <dt>PV</dt><dd>${pips(b.hp)} ${HP[b.hp]}</dd>
        <dt>Portée</dt><dd>${pips(b.range)} ${RANGE[b.range]}</dd>
        <dt>Dégâts</dt><dd>${pips(b.dmg)} ${DMG[b.dmg]}</dd>
      </dl>
      ${numbers(b)}
      ${patchNotes(b)}
      ${b.tags.length ? `<ul class="taglist">${b.tags.map((t) => `<li>${esc(TAGS[t])}</li>`).join('')}</ul>` : ''}
      ${kit(b, ours ? squad(d.them) : [], context(d.mapId), ours)}
      ${side === 'them' ? '' : `<button type="button" class="flagbtn" data-act="flag" data-id="${b.id}" aria-pressed="${Boolean(flagged)}">${flagged ? 'Signalé comme faux · annuler' : 'Ce conseil me paraît faux'}</button>`}
    </div>`;
}

const take2 = (e) => `
  <button type="button" class="duo-pick" data-act="take" data-src="rank" data-id="${e.brawler.id}">
    <span class="name">${esc(e.brawler.name)}</span><span class="score">${fmt(e.score)}</span>
  </button>`;

function renderScope(d, info) {
  const box = $('portee');
  const may = info.may;
  box.hidden = !(may && d.phase === 'picks' && state.pool.size > 0);
  if (box.hidden) return;
  const theirs = turn(d) === 'them';
  const hint = may.fallback ? 'Aucun de tes brawlers n’est disponible : tous sont proposés.'
    : may.relaxed ? 'Notre équipe a déjà un de tes brawlers : les picks suivants sont proposés parmi tous.' : '';
  box.innerHTML = `
    ${theirs ? '<p class="hint">Réponses proposées parmi :</p>' : ''}
    <div class="segmented small" id="choix-portee" role="radiogroup" aria-label="${theirs ? 'Brawlers proposés en réponse' : 'Brawlers proposés'}">
      <button type="button" role="radio" aria-checked="${may.wanted}" data-act="scope" data-id="mine">Mes brawlers</button>
      <button type="button" role="radio" aria-checked="${!may.wanted}" data-act="scope" data-id="all">Tous</button>
    </div>
    ${hint ? `<p class="hint">${hint}</p>` : ''}`;
}

function renderDuo(d, info) {
  const box = $('duo');
  box.hidden = !info.duo;
  if (box.hidden) return;
  const [first, second] = info.duo.pair;
  const link = second.reasons.find((r) => r.rule.startsWith('syn-') && r.pts > 0) ?? second.reasons.find((r) => r.rule === 'gap');
  box.innerHTML = `
    <h2>Deux picks d’affilée : le meilleur duo</h2>
    <div class="duo-picks">${take2(first)}<span class="plus-sign" aria-hidden="true">+</span>${take2(second)}</div>
    <p class="hint">${link ? `${esc(second.brawler.name)} ${esc(lower(link.text))}. ` : ''}Touche-les dans cet ordre.</p>`;
}

function renderRanking(d, info) {
  const ranked = info.ranked;
  const side = turn(d);
  const title = d.phase === 'bans' ? 'À bannir en priorité'
    : side === 'us' ? (info.may.active ? 'Meilleurs choix parmi mes brawlers' : 'Meilleurs choix pour nous')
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
    const ready = info.answers?.get(b.id);
    return `
      <li class="row">
        <div class="row-head">
          <button type="button" class="row-main" data-act="take" data-src="rank" data-id="${b.id}">
            <span class="rank"><span class="visually-hidden">${verb} le numéro </span>${i + 1}</span>
            <span class="who"><span class="name">${esc(b.name)}</span><span class="cls">${esc(b.cls)}</span>${b.check ? '<span class="flag">à vérifier</span>' : ''}</span>
            <span class="score">${fmt(r.score)}</span>
            <span class="bar"><i style="width:${Math.max(0, Math.min(100, (r.score / best) * 100)).toFixed(0)}%"></i></span>
            ${open ? '' : `<span class="reasons">${r.reasons.slice(0, 3).map(reasonLine).join('')}</span>`}
            ${ready ? `<span class="answer"><b>S’ils le prennent, réponds ${esc(ready.answer.brawler.name)}${ready.partner ? ` + ${esc(ready.partner.brawler.name)}` : ''}</b>${ready.why ? ` — ${esc(lower(ready.why))}` : ''}</span>` : ''}
          </button>
          <button type="button" class="row-info" data-act="info" data-id="${b.id}" aria-expanded="${open}">Fiche<span class="visually-hidden"> de ${esc(b.name)}</span></button>
        </div>
        ${open ? detail(r, d) : ''}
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
  const { total, duels } = balance(d);
  const gear = (label, choice) => (choice.options.length ? `
    <span class="gear"><b>${label}</b> ${choice.pick
    ? `${esc(choice.pick)} — ${esc(choice.why)}`
    : `${choice.unread ? 'pas d’avis' : 'au choix'} (${choice.options.map((o) => esc(o.name)).join(' ou ')})`}</span>` : '');
  const cards = duels.map(({ brawler: b, score, reasons }) => {
    const out = loadout(b, them, ctx);
    return `
      <div class="duel">
        <h3><span>${esc(b.name)}</span><span>${fmt(score)}</span></h3>
        <div class="reasons">${reasons.length ? reasons.slice(0, 4).map(reasonLine).join('') : reasonLine({ pts: 0, text: 'Aucun duel marqué face à leur équipe' })}</div>
        ${out ? `<p class="gears">${gear('Gadget', out.gadget)}${gear('Pouvoir star', out.starPower)}</p>` : ''}
      </div>`;
  }).join('');
  const lead = total > 1.5 ? ['us', 'Avantage pour nous'] : total < -1.5 ? ['them', 'Avantage pour eux'] : ['', 'Draft équilibrée'];
  const result = state.meta?.result ?? null;
  box.innerHTML = `
    <h2>Bilan des duels${onlyListed([...d.us, ...d.them]).length < 6 ? ' · brawlers hors liste non comptés' : ''}</h2>
    <p class="headline ${lead[0]}">${lead[1]} <span>${fmt(total)}</span></p>
    ${cards}
    <div class="result">
      <h3>Et le match ?</h3>
      <div class="segmented small" id="choix-resultat" role="radiogroup" aria-label="Résultat du match">
        <button type="button" role="radio" aria-checked="${result === 'win'}" data-act="result" data-id="win">Victoire</button>
        <button type="button" role="radio" aria-checked="${result === 'loss'}" data-act="result" data-id="loss">Défaite</button>
      </div>
      <p class="hint">${result ? 'Noté dans le journal, sur l’écran de départ.' : 'Note le résultat après la partie : le journal dira si les conseils tiennent.'}</p>
    </div>`;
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
  const info = analysis(d);
  renderBoard(d);
  renderTurn(d);
  renderScope(d, info);
  renderDuo(d, info);
  renderRanking(d, info);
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
  journalise();
  save();
  render();
  if (!keepScroll) window.scrollTo(0, 0);
  // Le rendu remplace les boutons : on rend le focus à l'annonce du tour.
  if (next && document.activeElement === document.body) $('tour').focus({ preventScroll: true });
}

/** Retient le rang que l'outil donnait à notre pick `id`, parmi tous les brawlers libres. */
function noteRank(d, id) {
  if (d.phase !== 'picks' || turn(d) !== 'us' || !state.meta) return;
  const rank = ourRanking(d, { everyone: true }).ranked.findIndex((e) => e.brawler.id === id) + 1;
  const others = state.meta.ranks.filter((r) => r.id !== id);
  state.meta = { ...state.meta, ranks: rank ? [...others, { id, rank }] : others };
}

function take(id, el) {
  const d = state.draft;
  const src = el?.dataset.src;
  noteRank(d, id);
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
  scope: (id) => {
    state.scope = nextScope({ scope: state.scope, tapped: id, mine: state.pool, us: state.draft.us });
    state.limit = PAGE;
    save();
    render();
  },
  mine: (id) => {
    // Un nouvel ensemble : le calcul en cache voit que la liste a changé.
    const next = new Set(state.pool);
    if (!next.delete(id)) next.add(id);
    state.pool = next;
    save();
    renderPool();
    document.querySelector(`#choix-pool [data-id="${id}"]`)?.focus();
  },
  pen: (id) => { state.pen = id; renderTiers(); },
  tier: (id) => {
    // Un second appui avec le même niveau retire le brawler de la tier list.
    setTiers(place(state.tiers, id, state.tiers.get(id) === state.pen ? null : state.pen));
    document.querySelector(`#choix-tiers [data-id="${id}"]`)?.focus();
  },
  flag: (id) => {
    const kind = state.draft.phase === 'bans' ? 'ban' : 'pick';
    state.meta = { ...state.meta, wrong: toggleWrong(state.meta.wrong, id, kind) };
    journalise();
    save();
    render();
    document.querySelector(`.flagbtn[data-id="${id}"]`)?.focus();
  },
  result: (id) => {
    // Un second appui retire le résultat noté par erreur, mais pas un double appui.
    const now = performance.now();
    if (now - state.lastResult < 2 * DOUBLE_TAP_MS) return;
    state.lastResult = now;
    state.meta = { ...state.meta, result: state.meta.result === id ? null : id };
    journalise();
    save();
    render();
  },
  'journal-open': () => { state.journalOpen = !state.journalOpen; state.confirmClear = false; renderJournal(); },
  'journal-copy': async () => {
    const area = $('journal-texte');
    let done = false;
    try { await navigator.clipboard.writeText(area.value); done = true; } catch { /* presse-papiers refusé : on sélectionne le texte */ }
    if (!done) { area.focus(); area.select(); }
    $('journal-copier').textContent = done ? 'Copié' : 'Sélectionné : copie-le à la main';
  },
  'journal-clear': () => {
    if (!state.confirmClear) { state.confirmClear = true; renderJournal(); return; }
    state.history = [];
    state.confirmClear = false;
    state.journalOpen = false;
    save();
    renderJournal();
  },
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
  $('commencer').addEventListener('click', () => {
    state.meta = notes(null, Date.now());
    state.scope = 'auto';
    commit(createDraft(state.setup));
  });
  $('nouvelle').addEventListener('click', () => {
    const kept = keepPrevious(state.previous, state.draft);
    if (kept === state.draft) state.previousMeta = state.meta;
    state.previous = kept;
    state.meta = null;
    commit(null);
  });
  $('reprendre').addEventListener('click', () => {
    state.meta = state.previousMeta ?? notes(null, Date.now());
    commit(state.previous);
  });
  $('pool-vide').addEventListener('click', () => { state.pool = new Set(); save(); renderPool(); });
  $('tiers-vide').addEventListener('click', () => setTiers(new Map(), 'Tier list effacée.'));
  $('tiers-depart').addEventListener('click', () => {
    state.tiers = STARTING_TIERS;
    state.tiersAt = null;
    state.tiersNote = 'Tier list de départ remise.';
    save();
    render();
  });
  $('lire-tiers').addEventListener('click', () => {
    const { tiers, unknown } = parseTiers($('texte-tiers').value, BRAWLERS);
    if (tiers.size === 0) {
      state.tiersNote = 'Aucun brawler reconnu : écris un niveau par ligne, par exemple « S : Hank, Chuck ».';
      renderTiers();
      return;
    }
    const shown = unknown.slice(0, 8).join(', ');
    setTiers(tiers, `${plural(tiers.size, 'brawler')} placé${tiers.size > 1 ? 's' : ''}.${unknown.length ? ` Non reconnu${unknown.length > 1 ? 's' : ''} : ${shown}${unknown.length > 8 ? '…' : ''}.` : ''}`);
  });
  $('voir-plus').addEventListener('click', () => { state.limit += 12; render(); });
  $('recherche').addEventListener('input', (event) => { state.query = event.target.value; renderResults(state.draft); });
  render();
  connect();
}

const hot = window.claude?.hot;
hot?.snapshot?.(snapshot);
if (hot?.ready) hot.ready(start); else start(hot?.data ?? {});
