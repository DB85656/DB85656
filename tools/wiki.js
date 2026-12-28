// Lecture d'une page de brawler du wiki Brawl Stars (wikitexte).
// On n'en garde que des faits : chiffres, noms, et la nature de chaque effet.

/** Découpe `{{Modèle|a = 1|b = 2}}` en champs, sans couper les modèles ni les liens imbriqués. */
export function infobox(text) {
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
  const m = /\d+(?:\.\d+)?/.exec(value ?? '');
  return m ? Number(m[0]) : null;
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

function entries(body) {
  return body.split(/^===\s*/m).slice(1).map((chunk) => ({
    name: chunk.slice(0, chunk.indexOf('===')).trim(),
    // La première citation est la description donnée en jeu.
    text: (/\{\{Quote\|([^{}]*)\}\}/.exec(chunk)?.[1] ?? '').trim(),
  })).filter((e) => e.name);
}

/** Les deux gadgets et les deux pouvoirs stars, avec leur description en jeu. */
export function kit(text) {
  return { gadgets: entries(section(text, 'Gadgets')), starPowers: entries(section(text, 'Star Powers')) };
}

// Une description qui parle de dégâts subis ou réduits : c'est une protection, pas une attaque.
const DEFENSIVE = /\b(damage (\w+ ){0,3}(takes?|receives?|taken|received)|incoming (damage|hits)|(lose|reduc\w+) ([\w%]+ ){0,5}(their|the) damage|damage reduction|less damage|reduc\w+ (all |any |incoming )?damage)\b/i;
const OFFENSIVE = /\b(deal\w*|does|do|adds?|gains?|extra|additional|more|bonus|increas\w+|double|triple)\b[^.]{0,30}\bdamage\b|\+\d+%? damage|damage per second|\bburn\w*|\bon fire\b|damages? (\w+ )?enemies|hurt enemies|\d+% more (?!health|speed)\w+|\bdamage (is )?(increased|boost\w*)/i;

const EFFECTS = [
  ['mobility', /\b(dash(es|ing)?|jumps?|leaps?|teleports?|(gains?|increas\w+|boost\w*|extra|more) ([\w%]+ ){0,3}movement speed|movement speed (is )?(increased|boost\w*)|(moves?|runs?) (\d+% )?faster|speed boost|travels? to|fl(y|ies) into the air)\b|\+\d+% speed/i],
  ['heal', /\bheal(s|ed|ing)?\b|\bregenerat\w+|\b(regain|recover|restor)\w* [^.]{0,40}(health|hit points)\b|health is (fully )?restored/i],
  ['shield', (t) => DEFENSIVE.test(t) || /\b(shield\w*|immun\w+|invulnerab\w+|untargetable)\b|\+\d+ health\b/i.test(t)],
  ['control', /\b(slow(s|ed|ing)?|stun(s|ned|ning)?|knock(s|ed|ing)? ?(\w+ ){0,3}(back|up|upwards)|pull(s|ed|ing)?|push(es|ed|ing)?|immobili\w+|freez\w+|silenc\w+|root(s|ed)?|hypnoti\w+|sleep)\b|prevent\w* (the enemy|them|enemies) from attacking|enemies in the air/i],
  ['vision', /\b(reveal(s|ed|ing)?|see (all )?enemies|sight|spots? enemies)\b/i],
  ['stealth', /\b(invisib\w+|stealth\w*)\b/i],
  ['wallbreak', /\b(destroy(s|ed|ing)?|break(s|ing)?|bash(es)?) (through )?(walls?|obstacles?|cover|terrain|the environment)\b/i],
  ['walls', /\b(go(es)?|pass(es)?|travels?) through walls\b|\bbounces? (off|from) walls\b/i],
  ['cover', /\b(as cover|provide (\w+ )?cover|rebuilds? the environment|wall of wind|wind wall|blocks? (\w+ )?projectiles)\b/i],
  ['damage', (t) => !DEFENSIVE.test(t) && OFFENSIVE.test(t)],
  ['range', /\b(increas\w+|longer|extra|more|extend\w*) (\w+ ){0,3}range\b|\brange (\w+ ){0,5}(is |are )?(increased|extended)\b/i],
  ['reload', /\b(reload\w*|ammo capacity|(extra|more|additional) ammo)\b/i],
  ['super', /\bsuper (charg\w+|is recharged)|\bcharg\w+ (\d+% of )?(the|his|her|its|their|\w+'s) super\b|\bsuper (\w+ ){0,3}(re)?charged\b|\brecharges? (\w+ ){0,2}super\b/i],
  ['summon', /\b(spawn\w*|summons?|turret|deploys?|releases? \d+)\b/i],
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
  const tagged = (list) => list.map((e) => ({ name: e.name, fx: effects(e.text) }));
  return {
    hp: leading(get('Health')),
    range: usefulRange(get('AttackRange')),
    speed: leading(get('MovementSpeed')),
    reload: leading(get('Reload')),
    hit: leading(get('Attack')),
    hits: leading(get('AttackBullets')) ?? 1,
    gadgets: tagged(gadgets),
    starPowers: tagged(starPowers),
  };
}
