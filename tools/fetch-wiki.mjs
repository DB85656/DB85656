// Met à jour src/data/stats.js depuis le wiki Brawl Stars (brawlstars.fandom.com).
//
//   node tools/fetch-wiki.mjs
//
// À relancer après un équilibrage ou l'ajout d'un brawler dans brawlers.js.
// Derrière un proxy : NODE_USE_ENV_PROXY=1 node tools/fetch-wiki.mjs

import { writeFile } from 'node:fs/promises';
import { BRAWLERS } from '../src/data/brawlers.js';
import { stats } from './wiki.js';

const API = 'https://brawlstars.fandom.com/api.php';
const BATCH = 20;
const sleep = (ms) => new Promise((done) => { setTimeout(done, ms); });

async function pages(titles) {
  const query = new URLSearchParams({
    action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', format: 'json', redirects: '1', titles: titles.join('|'),
  });
  const res = await fetch(`${API}?${query}`, { headers: { 'User-Agent': 'draft-helper-data-fetch/1.0' } });
  if (!res.ok) throw new Error(`Le wiki a répondu ${res.status}`);
  const { query: q } = await res.json();
  // Le wiki peut normaliser ou rediriger un titre : on retrouve celui qu'on a demandé.
  const asked = new Map();
  for (const step of [q.normalized ?? [], q.redirects ?? []]) {
    for (const { from, to } of step) asked.set(to, asked.get(from) ?? from);
  }
  const out = new Map();
  for (const page of Object.values(q.pages)) {
    const text = page.revisions?.[0]?.slots?.main?.['*'];
    if (text) out.set(asked.get(page.title) ?? page.title, text);
  }
  return out;
}

const result = {};
const missing = [];
for (let i = 0; i < BRAWLERS.length; i += BATCH) {
  const group = BRAWLERS.slice(i, i + BATCH);
  const texts = await pages(group.map((b) => b.name));
  for (const b of group) {
    const s = texts.has(b.name) ? stats(texts.get(b.name)) : null;
    if (s) result[b.id] = s; else missing.push(b.name);
  }
  if (i + BATCH < BRAWLERS.length) await sleep(1000);
}

const lines = Object.keys(result).sort().map((id) => `  ${JSON.stringify(id)}: ${JSON.stringify(result[id])},`);
await writeFile(new URL('../src/data/stats.js', import.meta.url), `// Fichier généré par tools/fetch-wiki.mjs : ne pas modifier à la main.
// Source : wiki Brawl Stars (brawlstars.fandom.com), valeurs au niveau 1.
//
//   hp     points de vie            range  portée de l'attaque, en cases
//   speed  vitesse de déplacement   reload secondes pour recharger une munition
//   hit    dégâts d'un projectile   hits   projectiles par attaque
//   fx     ce qu'apporte le gadget ou le pouvoir star (voir FX dans tags.js)

export const STATS_DATE = ${JSON.stringify(new Date().toISOString().slice(0, 10))};

export const STATS = {
${lines.join('\n')}
};
`);
console.log(`${Object.keys(result).length} fiches écrites.${missing.length ? ` Sans page : ${missing.join(', ')}.` : ''}`);
