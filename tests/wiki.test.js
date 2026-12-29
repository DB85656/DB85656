import { test } from 'node:test';
import assert from 'node:assert/strict';
import { infobox, leading, usefulRange, kit, effects, stats } from '../tools/wiki.js';

const PAGE = `{{Notice}}
{{Brawler Infobox|Title = Hi|Class = Tank|MovementSpeed = 770 (Fast)<br>900 (with Boots)|Health = 5000
|AttackRange = 5.33 (Normal)<br>4.67 (with Thing)|Reload = 1.6 seconds (Normal)|AttackBullets = 5<br>7 (with Thing)
|AttackLabel = Damage per shell|Attack = 440|Link = [[Page|shown]]|Nested = {{Icon|a|b}}|Gadget1Name = Boots}}
Intro text.

==Attack: Bang==
{{Quote|Fires shells.}}

==Gadgets==
===Boots===
{{Quote|Dashes forward and reloads all ammo! Cooldown: 16 seconds.}}
{{Gadget|1}}
The dash is cancelled if stunned or knocked back.

{{Quote|Take no damage while dashing.}}{{Buffie|Gadget}}
With the Buffie, immune while dashing.

===Bandage===
{{Quote|Instantly heals for 1500 health.}}{{Gadget|2}}
Text.

==Star Powers==
===Thick Skin===
{{Quote|Gains a shield that reduces all damage by 30% when below 40% health.}}
{{StarPower|1}}

===Rage===
{{Quote|Reload speed doubles when below 60% health.}}{{StarPower|2}}

==Hypercharge: Boom==
{{Quote|Bigger.}}
`;

test('infobox reads fields whatever the template is called, keeping nested templates whole', () => {
  const f = infobox(PAGE);
  assert.equal(f.Health, '5000');
  assert.equal(f.Class, 'Tank');
  assert.equal(f.Nested, '{{Icon|a|b}}');
  assert.equal(f.Link, '[[Page|shown]]');
  assert.equal(infobox('{{Kaze Infobox|Health1 = 4100|Health2 = 4100}}').Health1, '4100');
  assert.equal(infobox('{{Brawler_Infobox|Health = 3000}}').Health, '3000');
  assert.equal(infobox('no template here'), null);
});

test('leading takes the first number of a field', () => {
  assert.equal(leading('7.67 (Long)<br>10 (with Clay Pigeons)'), 7.67);
  assert.equal(leading('1.6 seconds (Normal)'), 1.6);
  assert.equal(leading('3500\n<!-- Attack -->'), 3500);
  assert.equal(leading(''), null);
  assert.equal(leading(undefined), null);
});

test('usefulRange is the first value, or the largest unconditional one when the first is a minimum', () => {
  assert.equal(usefulRange('5.33 (Normal)<br>4.67 (with Thing)'), 5.33);
  assert.equal(usefulRange('1.67 (min. range)<br> 3.33 (max. range)'), 3.33);
  assert.equal(usefulRange('4 (min range; Normal)<br>8.33 (max range; Long)<br>12 (with Gadget)'), 8.33);
  assert.equal(usefulRange('2.67 (kick; Short)<br>9.33 (shoe; Very Long)'), 2.67);
  assert.equal(usefulRange(''), null);
});

test('kit lists both gadgets and both star powers with their in-game description only', () => {
  const k = kit(PAGE);
  assert.deepEqual(k.gadgets.map((g) => g.name), ['Boots', 'Bandage']);
  assert.deepEqual(k.starPowers.map((g) => g.name), ['Thick Skin', 'Rage']);
  assert.equal(k.gadgets[0].text, 'Dashes forward and reloads all ammo! Cooldown: 16 seconds.');
  assert.equal(k.starPowers[1].text, 'Reload speed doubles when below 60% health.');
});

test('effects names what an ability brings', () => {
  assert.deepEqual(effects('Dashes forward and reloads all ammo!'), ['mobility', 'reload']);
  assert.deepEqual(effects('Instantly heals for 1500 health.'), ['heal']);
  assert.deepEqual(effects('Gains a shield that reduces all damage by 30%.'), ['shield']);
  assert.deepEqual(effects('The next attack slows enemies for 2 seconds.'), ['control']);
  assert.deepEqual(effects('Stuns enemies around the bear.'), ['control']);
  assert.deepEqual(effects('Reveals enemies hiding in bushes for 4 seconds.'), ['vision']);
  assert.deepEqual(effects('The Super now destroys walls.'), ['wallbreak']);
  assert.deepEqual(effects('The next attack deals 40% more damage.'), ['damage']);
  assert.deepEqual(effects('Increases attack range by 2 tiles.'), ['range']);
  assert.deepEqual(effects('Movement speed is increased by 25%.'), ['mobility']);
  assert.deepEqual(effects('Becomes invisible for 3 seconds.'), ['stealth']);
  assert.deepEqual(effects('Spawns a second turret.'), ['summon']);
  assert.deepEqual(effects('Something unusual happens.'), []);
});

test('stats puts a whole page into the record the app stores', () => {
  assert.deepEqual(stats(PAGE), {
    hp: 5000, range: 5.33, speed: 770, reload: 1.6, hit: 440, hits: 5,
    gadgets: [
      { name: 'Boots', fx: ['mobility', 'reload'], buffie: { text: 'Take no damage while dashing.', fx: ['mobility', 'shield'] } },
      { name: 'Bandage', fx: ['heal'] },
    ],
    starPowers: [{ name: 'Thick Skin', fx: ['shield'] }, { name: 'Rage', fx: ['reload'] }],
    buffies: true,
  });
});

test('stats reads the first form of a brawler that has two', () => {
  const s = stats('{{Kaze Infobox|Health1 = 4100|Health2 = 4100|AttackRange1 = 2.67 (Short)|AttackRange2 = 6.67|Attack1 = 750|Reload1 = 1 second}}');
  assert.equal(s.hp, 4100);
  assert.equal(s.range, 2.67);
  assert.equal(s.hit, 750);
  assert.equal(s.hits, 1);
  assert.deepEqual(s.gadgets, []);
});

test('stats returns null for a page without an infobox', () => {
  assert.equal(stats('just text'), null);
});

test('effects recognises the wordings the game actually uses', () => {
  const fx = (text) => effects(text);
  assert.deepEqual(fx('Regains 540 health from each attack.'), ['heal']);
  assert.deepEqual(fx('Instantly recovers 20% of his missing health.'), ['heal']);
  assert.deepEqual(fx('They recover 20% of their max hit points.'), ['heal']);
  assert.deepEqual(fx('Adds +200 damage per second to the attack.'), ['damage']);
  assert.deepEqual(fx('Fires a wave of needles that deal 1000 damage.'), ['damage']);
  assert.deepEqual(fx('The first bell does 150% damage.'), ['damage']);
  assert.deepEqual(fx('Enemies caught will burn for 4 seconds.'), ['damage']);
  assert.deepEqual(fx('Now rains down 44% more rockets.'), ['damage']);
  assert.deepEqual(fx('All damage he receives is reduced by 35%.'), ['shield']);
  assert.deepEqual(fx('The next damage taken is reduced by 50%.'), ['shield']);
  assert.deepEqual(fx('Gains +1360 health.'), ['shield']);
  assert.deepEqual(fx('Becomes untargetable for 2 seconds.'), ['shield']);
  assert.deepEqual(fx('Roots the first Brawler hit for 1.25 sec.'), ['control']);
  assert.deepEqual(fx('Lulls opponents to sleep for 1 second.'), ['control']);
  assert.deepEqual(fx('Prevents the enemy from attacking for 1 seconds.'), ['control']);
  assert.deepEqual(fx('Throws enemies in the air for a short time.'), ['control']);
  assert.deepEqual(fx('Spots enemies hidden in bushes from further away.'), ['vision']);
  assert.deepEqual(fx('Gives all allies sight into bushes.'), ['vision']);
  assert.deepEqual(fx('Creates a stealthy area for the team.'), ['stealth']);
  assert.deepEqual(fx('Fires a large rocket that destroys terrain.'), ['wallbreak']);
  assert.deepEqual(fx('The next Super can go through walls.'), ['walls']);
  assert.deepEqual(fx('The main attack now bounces off walls.'), ['walls']);
  assert.deepEqual(fx('Throws down 3 sandbags as cover.'), ['cover']);
  assert.deepEqual(fx('Creates a wall of wind that blocks projectiles.'), ['cover']);
  assert.deepEqual(fx('Increases Super charge rate by 30%.'), ['super']);
  assert.deepEqual(fx('Instantly charges the Super.'), ['super']);
  assert.deepEqual(fx('Runs 25% faster when health is low.'), ['mobility']);
  assert.deepEqual(fx('Gains +20% speed for 1 sec.'), ['mobility']);
  assert.deepEqual(fx('Releases 3 spiders that attack the nearest enemies.'), ['summon']);
});

test('effects does not mistake taking less damage for dealing more', () => {
  assert.deepEqual(effects('Transfers 30% incoming damage to the pet instead.'), ['shield']);
  assert.deepEqual(effects('Enemies lose up to 50% of their damage.'), ['shield']);
});

test('effects ignores an ammo cost and a projectile speed', () => {
  assert.deepEqual(effects('Fires a charm. Uses ammo.'), []);
  assert.deepEqual(effects('Requires full ammo to use and uses all ammo.'), []);
  assert.deepEqual(effects('Throws with 10% more speed.'), []);
  assert.deepEqual(effects('Loads a fourth rocket, increasing ammo capacity.'), ['reload']);
});

test('effects: slowing the enemy is control, not mobility', () => {
  assert.deepEqual(effects('Sides of the triangle slow enemy movement speed by 15% for 2 seconds.'), ['control']);
  assert.deepEqual(effects('Gains 20% extra movement speed near walls.'), ['mobility']);
  assert.deepEqual(effects('Gain 30% Movement Speed for 2.5 sec.'), ['mobility']);
});

test('leading reads a number written with a thousands comma', () => {
  assert.equal(leading('1,160'), 1160);
  assert.equal(leading('12,000 (max)'), 12000);
  assert.equal(leading('1.5 seconds, then 2'), 1.5);
});

test('infobox ignores HTML comments, even with a pipe inside', () => {
  const f = infobox('{{Brawler Infobox|Health = 3500\n<!-- Attack | notes -->|Attack = 900}}');
  assert.equal(f.Health, '3500');
  assert.equal(f.Attack, '900');
});

test('kit takes the first description of an ability even when it holds a nested template', () => {
  const page = `==Gadgets==
===Alpha===
{{Quote|Dashes forward {{Icon|x}} for 2 tiles.}}{{Gadget|1}}
{{Quote|Take no damage while dashing.}}{{Buffie|Gadget}}
===Beta===
{{Quote|Heals for 500.}}
====Notes====
Not an ability.
==Star Powers==
===One===
{{Quote|Slows enemies.}}
===Two===
{{Quote|Reloads faster.}}
`;
  const k = kit(page);
  assert.deepEqual(k.gadgets.map((g) => g.name), ['Alpha', 'Beta']);
  assert.equal(k.gadgets[0].text, 'Dashes forward for 2 tiles.');
});

test('effects: cutting heals is not healing, a decoy is not damage', () => {
  assert.deepEqual(effects("Byron's Super will also cause opponents to receive 75% less healing from any source for 9 seconds."), ['antiheal']);
  assert.deepEqual(effects('Wendy launches a wind grenade that slows all enemies hit and stops them healing momentarily.'), ['control', 'antiheal']);
  assert.deepEqual(effects('Leon creates an illusion of himself to confuse his enemies. The clone attacks enemies dealing minor damage.'), ['summon']);
  // Ses propres fléchettes soignent moins : ce n'est ni un anti-soin ni une protection.
  const darts = effects("Byron's next attack shoots 3 darts instead of one, each dealing 20% less damage and 40% less healing.");
  assert.ok(darts.includes('heal') && !darts.includes('antiheal') && !darts.includes('shield'), darts.join());
});

test('effects: every way the game words a speed boost is mobility', () => {
  for (const text of [
    'While near the Damage Booster, 8-Bit gains +25% Movement Speed.',
    'Hitting an enemy Brawler gives +2 sec movement speed.',
    'Stunning an enemy grants +30% movement speed for 3 sec.',
    'Movement speed increases while moving.',
    'Has extremely increased movement speed during his Super.',
    'Max momentarily boosts up her movement speed and that of nearby allies.',
    "Colt's movement speed is increased by 13%.",
  ]) assert.ok(effects(text).includes('mobility'), text);
  assert.deepEqual(effects('Reduces the movement speed of enemies by 20%.'), ['control']);
});

test('stats keeps both ends when the damage grows with range or charge', () => {
  const piper = stats('{{Brawler Infobox|Health = 2800|AttackLabel = Damage at min. range|Attack = 360|AttackLabel2 = Damage at max. range|Attack2 = 1800}}');
  assert.equal(piper.hit, 360);
  assert.equal(piper.hitMax, 1800);
  const angelo = stats('{{Brawler Infobox|Health = 3100|AttackLabel = Min. Damage|Attack = 200|AttackLabel2 = Max. Damage|Attack2 = 2000}}');
  assert.equal(angelo.hitMax, 2000);
  assert.equal(stats('{{Brawler Infobox|Health = 2800|AttackLabel = Damage|Attack = 360|Attack2 = 900}}').hitMax, undefined);
});

test('effects: making enemies hit less hard is a protection, in the wiki\'s own words', () => {
  assert.deepEqual(effects("Crow's poison saps the strength of enemies, who deal 15% less damage while poisoned."), ['shield']);
});

test('effects: a slow is control however it is worded, never mobility', () => {
  assert.deepEqual(effects("Enemies' movement speed is reduced by 20%."), ['control']);
  assert.deepEqual(effects('Targets hit lose 25% of their movement speed.'), ['control']);
});

test('effects: cut heals are read in every wording, and a real heal beside them is kept', () => {
  assert.deepEqual(effects('Enemies hit heal 50% less.'), ['antiheal']);
  assert.deepEqual(effects('Heals allies for 500 and reduces healing of enemies by 50%.'), ['heal', 'antiheal']);
});

test('leading takes the first of several values separated by commas', () => {
  assert.equal(leading('420,560,700'), 420);
  assert.equal(leading('1,160'), 1160);
});

// ——— Équilibrages ———————————————————————————————————————————————————————
// Extraits tels que le wiki les écrit (pages Edgar, Thunder Frogs, 8-Bit).

const HISTORY = `==Tips==
*Not a change.

==History==
*19/12/20:
**{{Balance|Neutral|Edgar was added to the game and was available for every user to claim for free until 07/01/21.}}
* 15/03/21:
**{{Balance|Nerf|Edgar's health was decreased to 2800 (from 3000).}}
*03/11/26:
**{{Balance|Buff|Edgar's main attack healing was increased to 35% (from 25%).}}
**{{Balance|Nerf|8-Bit's level up reload speed boost was decreased to 1% (from 1,5%) in Brawl Arena.}}
**{{Balance|Nerf|Its damage in [[Showdown]] was decreased.}}
*11/11/26:
**{{Balance|Nerf|Thunder Frogs' Soothing Shock Gadget healing was decreased to 2400 (from 3200).}}
**{{Balance|Neutral|Thunder Frogs could be unlocked early from [[Brawl Boxes|Thunder Frogs Boxes]], or from the {{Link|Supercell Store}}.}}

==Cosmetics==
*01/01/27:
**{{Balance|Buff|Not history.}}
`;

test('history reads the dated balance changes of a page, in order, and nothing outside the section', async () => {
  const { history } = await import('../tools/wiki.js');
  const got = history(HISTORY);
  assert.deepEqual(got.map((e) => `${e.date} ${e.kind}`), [
    '2020-12-19 neutral', '2021-03-15 nerf', '2026-11-03 buff', '2026-11-03 nerf', '2026-11-03 nerf', '2026-11-11 nerf', '2026-11-11 neutral',
  ]);
  assert.equal(got[1].text, "Edgar's health was decreased to 2800 (from 3000).");
  assert.equal(got[6].text, 'Thunder Frogs could be unlocked early from Thunder Frogs Boxes, or from the Supercell Store.');
  assert.deepEqual(history('No such section'), []);
});

test('balance keeps the buffs and nerfs since a date, without those of other game modes', async () => {
  const { history, balance } = await import('../tools/wiki.js');
  assert.deepEqual(balance(history(HISTORY), '2026-10-22'), {
    date: '2026-11-11', buffs: 1, nerfs: 1,
    notes: [
      { kind: 'buff', text: "Edgar's main attack healing was increased to 35% (from 25%)." },
      { kind: 'nerf', text: "Thunder Frogs' Soothing Shock Gadget healing was decreased to 2400 (from 3200)." },
    ],
  });
  assert.equal(balance(history(HISTORY), '2026-11-12'), null);
});

test('lastBalance is the day of the most recent buff or nerf that counts in three against three', async () => {
  const { history, lastBalance } = await import('../tools/wiki.js');
  assert.equal(lastBalance([history(HISTORY), history('==History==\n*12/11/26:\n**{{Balance|Nerf|X was decreased in Brawl Arena.}}\n*01/09/26:\n**{{Balance|Buff|Y.}}')]), '2026-11-11');
  assert.equal(lastBalance([[]]), null);
});

test('released is the first day of the history', async () => {
  const { history, released } = await import('../tools/wiki.js');
  assert.equal(released(history(HISTORY)), '2020-12-19');
  assert.equal(released([]), null);
});

// ——— Buffies ——————————————————————————————————————————————————————————

const BUFFIE_PAGE = `{{Brawler Infobox|Health = 3900|Attack = 340}}
==Gadgets==
===Fast Forward===
{{Quote|Shelly dashes ahead, skipping a few unnecessary steps! Cooldown: 16 seconds.}}
{{Gadget|1}}
Details about the dash.

{{Quote|Take no damage while dashing.}}{{Buffie|Gadget}}
With the Buffie, Shelly becomes immune to damage while dashing.

===Clay Pigeons===
{{Quote|Shelly focuses her fire to a smaller area with an increased range.}}
{{Gadget|2}}
{{Quote|Attacks slow enemies. Increases duration with each hit.}}{{Buffie|Gadget}}
==Star Powers==
===Shell Shock===
{{Quote|Shelly's Super shells slow down enemies for 2 sec!}}
{{StarPower|1}}
===Band-Aid===
{{Quote|When Shelly falls below 40% health, she instantly heals.}}
{{Quote|Gain 15% movement speed for 3 secs.}}{{Buffie|Star}}
`;

test('kit reads the Buffie of an ability: the description that the Buffie template follows', () => {
  const k = kit(BUFFIE_PAGE);
  assert.equal(k.gadgets[0].text, 'Shelly dashes ahead, skipping a few unnecessary steps! Cooldown: 16 seconds.');
  assert.equal(k.gadgets[0].buffie, 'Take no damage while dashing.');
  assert.equal(k.gadgets[1].buffie, 'Attacks slow enemies. Increases duration with each hit.');
  assert.equal(k.starPowers[0].buffie, '');
  assert.equal(k.starPowers[1].buffie, 'Gain 15% movement speed for 3 secs.');
});

test('stats keeps each Buffie with its text and what it brings, and marks the brawler as having Buffies', () => {
  const s = stats(BUFFIE_PAGE);
  assert.equal(s.buffies, true);
  assert.deepEqual(s.gadgets[0], { name: 'Fast Forward', fx: ['mobility'], buffie: { text: 'Take no damage while dashing.', fx: ['mobility', 'shield'] } });
  assert.deepEqual(s.gadgets[1].buffie, { text: 'Attacks slow enemies. Increases duration with each hit.', fx: ['control'] });
  assert.deepEqual(s.starPowers[0], { name: 'Shell Shock', fx: ['control'] });
  assert.deepEqual(s.starPowers[1].buffie, { text: 'Gain 15% movement speed for 3 secs.', fx: ['mobility'] });
});

test('stats: a brawler without Buffies carries no mark', () => {
  assert.equal('buffies' in stats('{{Brawler Infobox|Health = 3000}}\n==Gadgets==\n===Alpha===\n{{Quote|Heals for 500.}}'), false);
});
