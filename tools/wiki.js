// Lecture d'une page de brawler du wiki Brawl Stars (wikitexte).
// On n'en garde que des faits : chiffres, noms, et la nature de chaque effet.

const bare = (text) => text.replace(/<!--[\s\S]*?-->/g, '');

/** Découpe `{{Modèle|a = 1|b = 2}}` en champs, sans couper les modèles ni les liens imbriqués. */
export function infobox(page) {
  const text = bare(page);
  const start = text.search(/\{\{[^|{}]*Infobox\s*\|/);
  if (start < 0) return null;
  const fields = {};
  let depth = 0;
  let current = '';
  const flush = () => {
    const eq = current.indexOf('=');
    if (eq > 0) fields[current.slice(0, eq).trim()] = current.slice(eq + 1).trim();
    current = '';
  };
  for (let i = start; i < text.length; i += 1) {
    const two = text.slice(i, i + 2);
    if (two === '{{' || two === '[[') { depth += 1; if (depth > 1) current += two; i += 1; continue; }
    if (two === '}}' || two === ']]') {
      depth -= 1;
      if (depth === 0) { flush(); break; }
      current += two; i += 1; continue;
    }
    if (text[i] === '|' && depth === 1) flush(); else current += text[i];
  }
  return fields;
}

/** Premier nombre d'un champ : « 7.67 (Long)<br>10 (avec gadget) » → 7.67. */
export function leading(value) {
  // « 1,160 » est un millier ; « 420,560,700 » est une liste, dont on lit la première valeur.
  const m = /\d{1,3},\d{3}(?![,\d])(?:\.\d+)?|\d+(?:\.\d+)?/.exec(value ?? '');
  return m ? Number(m[0].replace(/,/g, '')) : null;
}

/** Portée utile : la première valeur, ou la plus grande sans condition si la première est un minimum. */
export function usefulRange(value) {
  const parts = (value ?? '').split(/<br\s*\/?>/i)
    .map((p) => ({ n: leading(p), note: (/\(([^)]*)\)/.exec(p)?.[1] ?? '').toLowerCase() }))
    .filter((p) => p.n !== null);
  if (parts.length === 0) return null;
  if (!parts[0].note.includes('min')) return parts[0].n;
  return Math.max(...parts.filter((p) => !/\b(with|after)\b/.test(p.note)).map((p) => p.n));
}

function section(text, title) {
  const start = text.search(new RegExp(`^==\\s*${title}\\s*==\\s*$`, 'm'));
  if (start < 0) return '';
  const rest = text.slice(start).replace(/^.*\n/, '');
  const end = rest.search(/^==[^=]/m);
  return end < 0 ? rest : rest.slice(0, end);
}

/** La première citation d'un passage, sans les modèles qu'elle contient. */
function quote(chunk) {
  const start = chunk.indexOf('{{Quote|');
  if (start < 0) return '';
  let depth = 0;
  let out = '';
  for (let i = start; i < chunk.length; i += 1) {
    const two = chunk.slice(i, i + 2);
    if (two === '{{') { depth += 1; i += 1; continue; }
    if (two === '}}') { depth -= 1; i += 1; if (depth === 0) break; continue; }
    if (depth === 1) out += chunk[i];
  }
  return out.replace(/^Quote\|/, '').replace(/\s+/g, ' ').trim();
}

/** La description du Buffie d'une capacité : la citation que le modèle {{Buffie}} suit. */
function buffieQuote(chunk) {
  const mark = chunk.indexOf('{{Buffie|');
  const start = mark < 0 ? -1 : chunk.lastIndexOf('{{Quote|', mark);
  return start < 0 ? '' : quote(chunk.slice(start, mark));
}

function entries(body) {
  // Un titre de niveau 3 par capacité ; un sous-titre plus profond ferme sa description.
  return body.split(/^===(?!=)\s*/m).slice(1).map((chunk) => ({
    name: chunk.slice(0, chunk.indexOf('===')).trim(),
    // La première citation est la description donnée en jeu.
    text: quote(chunk.split(/^====/m)[0]),
    buffie: buffieQuote(chunk.split(/^====/m)[0]),
  })).filter((e) => e.name);
}

/** Les deux gadgets et les deux pouvoirs stars, avec leur description en jeu. */
export function kit(text) {
  const page = bare(text);
  return { gadgets: entries(section(page, 'Gadgets')), starPowers: entries(section(page, 'Star Powers')) };
}

// Une description qui parle de dégâts subis ou réduits : c'est une protection, pas une attaque.
const DEFENSIVE = /\b(damage (\w+ ){0,3}(takes?|receives?|taken|received)|incoming (damage|hits)|(lose|reduc\w+) ([\w%]+ ){0,5}(their|the) damage|damage reduction|(?<!deal\w* [\w%]+ )less damage|\b(who|them|they|enem\w+|opponents?|targets?) (\w+ ){0,3}deal ([\w%]+ )?less damage|reduc\w+ (all |any |incoming )?damage)\b/i;
const OFFENSIVE = /\b(deal\w*|does|do|adds?|gains?|extra|additional|more|bonus|increas\w+|double|triple)\b[^.]{0,30}\bdamage\b|\+\d+%? damage|damage per second|\bburn\w*|\bon fire\b|damages? (\w+ )?enemies|hurt enemies|\d+% more (?!health|speed)\w+|\bdamage (is )?(increased|boost\w*)/i;

// Ralentir l'adversaire n'est pas aller plus vite soi-même.
const SLOWS = /\b(slow\w*|reduc\w+|decreas\w+|lower\w*|loses?)\b[^.]{0,40}\bmovement speed\b|\bmovement speed (is |are )?(reduced|decreased|lowered|slowed)\b/i;
// Les soins de l'adversaire sont réduits : l'inverse d'un soin.
const ANTIHEAL = /\b(opponents?|enem(y|ies)|them|targets?)\b[^.]{0,60}\b(less healing|healing (effects? )?(is |are )?reduced|heals? \d+% less)\b|\b(stops?|prevents?) (them|enemies|opponents) (from )?healing\b|\b(reduc\w+|block\w*|prevent\w*) (the |all )?healing\b[^.]{0,30}/gi;
// Un leurre : les dégâts annoncés sont les siens, pas un bonus pour le brawler.
const DECOY = /\b(clones?|illusions?|decoys?)\b/i;
const MOVES = /\b(dash(es|ing)?|jumps?|leaps?|teleports?|(moves?|runs?) (\d+% )?faster|speed boost|travels? to|fl(y|ies) into the air)\b|\+\d+% speed/i;
const HEALS = /\bheal(s|ed|ing)?\b|\bregenerat\w+|\b(regain|recover|restor)\w* [^.]{0,40}(health|hit points)\b|health is (fully )?restored/i;

const CONTROLS = /\b(slow(s|ed|ing)?|stun(s|ned|ning)?|knock(s|ed|ing)? ?(\w+ ){0,3}(back|up|upwards)|pull(s|ed|ing)?|push(es|ed|ing)?|immobili\w+|freez\w+|silenc\w+|root(s|ed)?|hypnoti\w+|sleep)\b|prevent\w* (the enemy|them|enemies) from attacking|enemies in the air/i;

const EFFECTS = [
  ['mobility', (t) => MOVES.test(t) || (/\bmovement speed\b/i.test(t) && !SLOWS.test(t))],
  // Un soin compte s'il en reste un une fois retirée la phrase qui réduit ceux de l'adversaire.
  ['heal', (t) => HEALS.test(t.replace(ANTIHEAL, ''))],
  ['shield', (t) => DEFENSIVE.test(t) || /\b(shield\w*|immun\w+|invulnerab\w+|untargetable|takes? no damage)\b|\+\d+ health\b/i.test(t)],
  ['control', (t) => SLOWS.test(t) || CONTROLS.test(t)],
  ['antiheal', (t) => t.search(ANTIHEAL) >= 0],
  ['vision', /\b(reveal(s|ed|ing)?|see (all )?enemies|sight|spots? enemies)\b/i],
  ['stealth', /\b(invisib\w+|stealth\w*)\b/i],
  ['wallbreak', /\b(destroy(s|ed|ing)?|break(s|ing)?|bash(es)?) (through )?(walls?|obstacles?|cover|terrain|the environment)\b/i],
  ['walls', /\b(go(es)?|pass(es)?|travels?) through walls\b|\bbounces? (off|from) walls\b/i],
  ['cover', /\b(as cover|provide (\w+ )?cover|rebuilds? the environment|wall of wind|wind wall|blocks? (\w+ )?projectiles)\b/i],
  ['damage', (t) => !DEFENSIVE.test(t) && !DECOY.test(t) && OFFENSIVE.test(t)],
  ['range', /\b(increas\w+|longer|extra|more|extend\w*) (\w+ ){0,3}range\b|\brange (\w+ ){0,5}(is |are )?(increased|extended)\b/i],
  ['reload', /\b(reload\w*|ammo capacity|(extra|more|additional) ammo)\b/i],
  ['super', /\bsuper (charg\w+|is recharged)|\bcharg\w+ (\d+% of )?(the|his|her|its|their|\w+'s) super\b|\bsuper (\w+ ){0,3}(re)?charged\b|\brecharges? (\w+ ){0,2}super\b/i],
  ['summon', /\b(spawn\w*|summons?|turret|deploys?|releases? \d+|clones?|illusions?|decoys?)\b/i],
];

/** Ce qu'apporte un gadget ou un pouvoir star, d'après sa description. */
export function effects(text) {
  return EFFECTS.filter(([, match]) => (typeof match === 'function' ? match(text) : match.test(text))).map(([id]) => id);
}

/** La fiche chiffrée tirée d'une page, ou null si la page n'a pas d'infobox. */
export function stats(text) {
  const f = infobox(text);
  if (!f) return null;
  // Un brawler à deux formes numérote ses champs : on lit la première.
  const get = (key) => f[key] ?? f[`${key}1`];
  const { gadgets, starPowers } = kit(text);
  // Un Buffie améliore la capacité : on garde son texte et ce qu'il apporte.
  const tagged = (list) => list.map((e) => ({
    name: e.name, fx: effects(e.text), ...(e.buffie ? { buffie: { text: e.buffie, fx: effects(e.buffie) } } : {}),
  }));
  const buffies = [...gadgets, ...starPowers].some((e) => e.buffie);
  return {
    hp: leading(get('Health')),
    range: usefulRange(get('AttackRange')),
    speed: leading(get('MovementSpeed')),
    reload: leading(get('Reload')),
    hit: leading(get('Attack')),
    // Dégâts qui montent avec la distance ou la charge : on garde aussi le maximum.
    ...(/\bmin\b/i.test(get('AttackLabel') ?? '') && /\bmax\b/i.test(f.AttackLabel2 ?? '') ? { hitMax: leading(f.Attack2) } : {}),
    hits: leading(get('AttackBullets')) ?? 1,
    gadgets: tagged(gadgets),
    starPowers: tagged(starPowers),
    ...(buffies ? { buffies: true } : {}),
  };
}

// ——— Équilibrages ——————————————————————————————————————————————————————

const KIND = { buff: 'buff', nerf: 'nerf', neutral: 'neutral' };
// Liens et modèles du wiki, réduits à leur libellé.
const plain = (text) => text
  .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
  .replace(/\{\{[^{}|]*\|([^{}|]*)(?:\|[^{}]*)?\}\}/g, '$1')
  .replace(/\s+/g, ' ').trim();
// Un changement propre à un mode hors trois contre trois ne dit rien d'une draft classée.
const elsewhere = (text) => /\b(Brawl Arena|Showdown)\b/.test(text);

/** Les changements datés de la section History : { date: 'AAAA-MM-JJ', kind, text }. */
export function history(page) {
  const text = bare(page);
  const start = text.search(/^==\s*History\s*==\s*$/m);
  if (start < 0) return [];
  const rest = text.slice(start).split('\n').slice(1);
  const out = [];
  let date = null;
  for (const line of rest) {
    if (/^==[^=]/.test(line)) break;
    const day = /^\*\s*(\d{1,2})\/(\d{1,2})\/(\d{2})\b/.exec(line);
    if (day) { date = `20${day[3]}-${day[2].padStart(2, '0')}-${day[1].padStart(2, '0')}`; continue; }
    const change = /^\*\*\s*\{\{Balance\|\s*(\w+)\s*\|(.*)\}\}\s*$/.exec(line);
    const kind = change && KIND[change[1].toLowerCase()];
    if (kind && date) out.push({ date, kind, text: plain(change[2]) });
  }
  return out;
}

const counts = (e) => e.kind !== 'neutral' && !elsewhere(e.text);

/** Le jour du dernier buff ou nerf, toutes pages confondues. */
export function lastBalance(histories) {
  const days = histories.flat().filter(counts).map((e) => e.date).sort();
  return days.length ? days[days.length - 1] : null;
}

/** Les buffs et nerfs d'un brawler depuis le jour `since` : { date, buffs, nerfs, notes }, ou null. */
export function balance(entries, since) {
  const recent = entries.filter((e) => counts(e) && e.date >= since);
  if (recent.length === 0) return null;
  return {
    date: recent.map((e) => e.date).sort().pop(),
    buffs: recent.filter((e) => e.kind === 'buff').length,
    nerfs: recent.filter((e) => e.kind === 'nerf').length,
    notes: recent.map(({ kind, text }) => ({ kind, text })),
  };
}

/** Le jour de sortie : le premier jour de l'historique. */
export const released = (entries) => entries[0]?.date ?? null;
