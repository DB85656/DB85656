# Outil de draft Brawl Stars — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A phone-first static web page that ranks the remaining brawlers at every turn of a ranked draft, with the reasons, from rules applied to per-brawler fact sheets.

**Architecture:** Plain data modules (brawlers, modes, maps) feed a pure rule engine that returns a score plus a list of reasons. A pure draft-state module tracks bans, the 1-2-2-1 pick order and undo. A thin DOM layer renders and handles taps.

**Tech Stack:** HTML, CSS, vanilla ES modules, no dependency, no build. Tests with `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-28-outil-draft-brawl-stars-design.md`

## Global Constraints

- UI copy in French. Code identifiers in English.
- No external request at runtime, no game artwork: names and text only.
- No dependency, no build step: files load by relative path as ES modules.
- Every score shown comes with at least one reason in plain words.
- Brawler facts live only in `src/data/brawlers.js`; rules never name a brawler.

## Review Focus

1. A brawler already banned or picked is tapped again → ignored, state unchanged.
2. Fewer than 6 bans (both teams banned the same one) → picks can still start.
3. Undo across the bans→picks boundary → returns to the ban phase with bans intact.
4. A fact sheet with a mistyped tag or out-of-range value → caught by a data test, not silently ignored.
5. First pick, no ally and no enemy yet → ranking is finite, ordered, with reasons (no NaN).
6. Saved draft that references a brawler or map no longer in the data → page starts a fresh draft.

---

### Task 1: Data — tags, brawlers, modes, maps

**Files:** Create `package.json`, `src/data/tags.js`, `src/data/brawlers.js`, `src/data/maps.js`; Test `tests/data.test.js`

**Interfaces — Produces:**
- `TAGS: Record<string, string>` (tag id → French label). Ids: `lob, pierce, wallbreak, dash, stun, knockback, slow, heal, selfheal, shield, summon, area, spread, reveal, invis, antiheal, tankbuster, burst, fast, safe`.
- `BRAWLERS: Brawler[]`, `Brawler = { id, name, cls, hp:1..5, range:1..5, dmg:1..5, tags:string[], note?:string }`. `cls` ∈ `CLASSES` (French class names). `BY_ID: Map<string, Brawler>`.
- `MODES: Mode[]`, `Mode = { id, name }`, ids `gemGrab, brawlBall, heist, bounty, knockout, hotZone`.
- `MAPS: GameMap[]`, `GameMap = { id, name, mode, open:0..2, walls:0..2, bushes:0..2 }`; each mode also has three generic maps (`<mode>-open`, `<mode>-mixed`, `<mode>-closed`).

- [ ] Test: ids unique; every field in range; every tag ∈ `TAGS`; every `cls` ∈ `CLASSES`; every map's mode exists; each mode has ≥ 3 maps; ≥ 90 brawlers (Review Focus 4).
- [ ] Run `node --test` → fails (modules missing).
- [ ] Write the data. Scales: hp 1 très fragile … 5 tank; range 1 mêlée, 2 courte, 3 moyenne, 4 longue, 5 très longue; dmg 1 faible … 5 énorme.
- [ ] Run `node --test` → passes. Commit.

### Task 2: Draft state

**Files:** Create `src/draft.js`; Test `tests/draft.test.js`

**Interfaces — Produces:**
- `PICK_ORDER = ['first','second','second','first','first','second']`
- `createDraft({ mode, mapId, firstPick: 'us'|'them' }) → Draft` with `phase: 'bans'`, `bans: []`, `us: []`, `them: []`, `log: []`.
- `ban(d, id) → Draft`, `startPicks(d) → Draft`, `pick(d, id) → Draft`, `undo(d) → Draft` (all return a new object; invalid actions return `d` itself).
- `turn(d) → 'us'|'them'|null`, `taken(d) → Set<string>`, `picksLeft(d, side) → number`, `MAX_BANS = 6`.
- `phase` becomes `'done'` after the 6th pick.

- [ ] Tests: pick order for `firstPick: 'us'` is us, them, them, us, us, them and mirrored for `'them'`; 7th pick ignored; ban of a taken id ignored; pick of a banned or picked id ignored (RF 1); `startPicks` works with 0–6 bans, 7th ban ignored (RF 2); undo reverses pick, `startPicks` and ban in order (RF 3); inputs never mutated.
- [ ] Run → fail. Implement by replaying `log`. Run → pass. Commit.

### Task 3: Rule engine

**Files:** Create `src/engine.js`; Test `tests/engine.test.js`

**Interfaces — Consumes** `Brawler`, `GameMap`. **Produces:**
- `Reason = { pts: number, text: string }`, `Ctx = { mode: string, map: GameMap }`
- `threat(a, b, ctx) → Reason[]` — why `a` beats `b` (pts > 0).
- `matchup(a, b, ctx) → { score, reasons }` — `threat(a,b)` minus `threat(b,a)`; texts name the opponent.
- `fit(b, ctx) → { score, reasons }` — map and mode adequacy.
- `teamGaps(allies, enemies, ctx) → { id, text, pts, fills(b) → boolean }[]`
- `exposure(b, pool, ctx) → { score, counters: Brawler[] }` — mean of the 3 worst matchups in `pool`.
- `scorePick({ ctx, allies, enemies, pool, enemyPicksLeft }) → Ranked[]`, `Ranked = { brawler, score, reasons }` sorted by score desc; reasons sorted by |pts| desc.
- `scoreBan({ ctx, pool }) → Ranked[]`.

Rules (each one reads facts only, each emits its own French reason):

| Rule | Condition | Points |
|---|---|---|
| Tient à distance | `a.range − b.range ≥ 2`, b has no `dash`/`fast`/`invis` | 1 + 0.5·map.open |
| Plonge sur un fragile | a has `dash` or `invis`, `a.dmg ≥ 4` or `burst`, `b.hp ≤ 2`, `b.range ≥ 3` | 2 (−1 if b has `stun`/`knockback`/`slow`) |
| Lanceur hors d'atteinte | a `lob`, `map.walls ≥ 1`, b has no `lob`/`dash`/`wallbreak`/`invis` | 1 + 0.5·map.walls |
| Fait fondre les tanks | `b.hp ≥ 4`, a `tankbuster` (2) or `a.dmg ≥ 5` (1.5) | |
| Trop solide pour lui | `a.hp ≥ 4`, `a.range ≤ 2`, `b.dmg ≤ 2`, b no `stun`/`knockback`/`slow`, `map.open < 2` | 1.5 |
| Stoppe les engagements | a `stun`/`knockback`/`slow`, `b.range ≤ 2` | 1.5 |
| Nettoie les invocations | a `pierce` or `area`, b `summon` | 1 |
| Coupe les soins | a `antiheal`, b `heal`/`selfheal` | 1 |
| Révèle l'invisible | a `reveal`, b `invis` | 1.5 |
| Ouvre ses abris | a `wallbreak`, b `lob` or (`b.range ≤ 2`, `map.walls ≥ 1`) | 1 |
| Gagne au contact | `a.range ≤ 2`, `a.dmg ≥ 4`, `b.range ≤ 1`, `a.hp ≥ b.hp − 1`, a not out-damaged | 1 |

`fit` covers map (open → range; walls → lob, short range, wallbreak; bushes → spread/reveal/invis) and mode (Gem Grab: zone control + carrier; Brawl Ball: wallbreak, tanks, knockback; Heist: `safe`, dmg; Bounty: range, no tanks; Knockout: range, heal; Hot Zone: area, lob, hp).

`scorePick` = `fit` + Σ `matchup` vs enemies + gap bonus (best gap filled) − `0.5 · exposure` when `enemyPicksLeft > 0`.
`scoreBan` = `fit` + mean matchup vs pool − 0.5·exposure: strong here and hard to answer.

- [ ] Tests, one per rule with two hand-built fact sheets (not real brawlers), plus: `matchup(a,b).score === −matchup(b,a).score`; map openness raises the outrange points; `scorePick` with empty teams returns finite sorted scores with ≥ 1 reason each (RF 5); a candidate that fills a gap outranks an identical one that doesn't; exposure is ignored on the last pick; real-data sanity: on an open Bounty map the top 10 has mean range ≥ 4, on a closed Brawl Ball map the top 10 contains a `wallbreak`.
- [ ] Run → fail. Implement. Run → pass. Commit.

### Task 4: Page

**Files:** Create `index.html`, `styles.css`, `src/app.js`, `src/store.js`, `README.md`; Test `tests/store.test.js`

**Interfaces — Consumes** everything above. **Produces:** `loadDraft(raw, { brawlerIds, mapIds }) → Draft|null` and `serialize(d) → string` in `src/store.js`.

Screens, one column, phone width first:
1. **Réglages** — mode chips, map chips for that mode, « Qui pick en premier ? » (Nous / Eux), « Commencer ».
2. **Draft** — sticky header: mode · map, both teams' 3 slots, ban strip, whose turn, « Annuler ». Body: ranked list for the side whose turn it is (rank, name, class, score bar, top 3 reasons as ± chips, a toggle for all reasons; tapping the row bans or picks it), then the team's gaps, then a search field and the full alphabetical grid for fast entry of anything not in the top list.
   - Ban phase: list is `scoreBan`; « Bans terminés » starts picks.
   - Our turn: « Meilleurs choix ». Their turn: « Ce qu'ils risquent de prendre » (same engine, sides swapped).
   - Done: both teams, each of our picks with its matchups, « Nouvelle draft ».

- [ ] Test `loadDraft`: round-trips a draft; returns `null` on garbage, on unknown brawler id, on unknown map id (RF 6).
- [ ] Run → fail. Implement store, page, styles. Run → pass.
- [ ] Drive a full draft in headless Chromium at 390×844: setup → 6 bans → 6 picks → done, undo once across bans→picks; no console error; one screenshot checked.
- [ ] Commit, push, publish the page.
