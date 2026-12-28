# Stage 1: Moves and Animations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Busy Pokémon use their own moves with the game's real effects, and resting ones sit, eat and look around, all inside today's Friend Area scenes.

**Architecture:** A Python decoder turns pinned pmd-red data into effect strips and one `moves/moves.json` in the local pack. Pure TypeScript modules choose each Pokémon's moves and work out what is on screen at a given moment. `src/webview/app.ts` only draws the result. A pack without `moves/moves.json` behaves exactly as it does today.

**Tech Stack:** TypeScript, node:test through tsx, Canvas 2D, Playwright, Python 3 with Pillow, unittest.

**Spec:** [2026-12-28-living-dungeon-design.md](../specs/2026-12-28-living-dungeon-design.md), build stage 1. The Substitute remains the target until stage 2 brings wild Pokémon.

## Global Constraints

- pmd-red revision `013475aa04f5be3191e5527c186d9bfceae7cae0`; SpriteCollab revision `47e5b9920bc5b2b491c53b18076300dc6813f103`.
- Artwork and game data go only to the local pack, with source URL, SHA-256 and credit. Nothing from them enters Git or the VSIX.
- Packs from earlier versions keep working.
- Quiet mode and reduced motion show no moving effects.
- No comments or docstrings in new or changed lines (`CLAUDE.md`).
- No Claude attribution in commits or pull requests (`tasks/lessons.md`).
- `npm run check` exits 0 before the stage is finished.
- Work on branch `feat/stage-1-moves`. Do not publish a release.

## Review Focus

1. A Pokémon whose learnset has no attacking move (Abra, Ditto, Tyrogue, Beldum) or that is newer than Generation 3: it still attacks, using moves of its type. (Task 4)
2. `moves.json` is damaged or an effect strip is missing: the guild still loads, uses today's scenes and says why. (Task 3)
3. An approval arrives in the middle of a move: every effect stops on the next frame. (Task 6)
4. The activity flips between editing and running mid-move: the current move finishes instead of jumping. (Task 6)
5. A sprite lacks the animation a move or rest pose asks for: it falls back and is still drawn. (Tasks 5 and 7)

## Game data facts

Checked against the pinned files on 28 December 2026.

- `src/effect_data.c`, `gUnknown_80B9CC4[448]`: one effect per entry. `animType` 1–3 means file `efob<effectId, 3 digits>`; 4 is a full-screen background, which is skipped. `unk8` is the palette: 0–13 selects `graphics/ax/pal/<n>.pal`, 14 the file's own. `animId` is the sequence. `unk1c` is the attachment point: 0 head, 1–3 body, -1 ground. `loop` is 0 or 1.
- `src/effect_data.c`, `gUnknown_80BDBC4[NUM_MOVE_IDS]`: one move per entry. `unk0` plays on the user before the move, `unk2` on the user at the hit frame, `unk4` on the target, and `unk6` flies between them. 0 means none. `useSineWobble` means the projectile arcs. `unk10` is the user's animation, using SpriteCollab's index numbers.
- If a file's sequence count is a multiple of 8, `animId` is the first of eight directions, ordered as in the app (0 = down, 2 = right).
- `data/move/move_data.json` is ordered by move ID, and `include/constants/move_id.h` gives the hexadecimal ID of each `MOVE_*` name. Match by ID: 17 of the 355 learnable moves are mislabelled there; Bite, for example, is `MonsterCategoryBite`.
- `data/monster/monster_data.json`: `dexInternal[0]` is the National Dex number. `data/monster/learnset/learnset_data.json` is keyed by Pokémon name.
- All moves together use 295 effects: 286 decode to visible strips, 4 are blank and 5 are backgrounds. All strips together were 0.7 MB; the largest cell was 192 × 192 and the longest strip 91 frames. Learnable moves use 277 of the 295.

## File Structure

| File | Responsibility |
| --- | --- |
| `src/animations.json` (new) | The one list of optional animations, read by both sprite importers |
| `scripts/rescue_moves.py` (new) | Decode effects, moves and learnsets into the pack |
| `scripts/test_rescue_moves.py` (new) | Decoder tests with synthetic data |
| `src/moves.ts` (new) | Move data types, validation, and choosing a Pokémon's moves |
| `src/battle.ts` (new) | What a move looks like at a given moment |
| `src/rest.ts` (new) | Which animation a resting Pokémon plays |
| `src/importer.ts`, `scripts/import-assets.py`, `scripts/upgrade-training.ts` | Import the longer animation list |
| `scripts/import_scenery.py` | Call the move importer and record receipts |
| `src/assets.ts`, `src/world.ts`, `src/gamedata.ts` | Attach move data and types to the pack |
| `src/webview/app.ts` | Draw moves, effects and rest poses; credits |

---

### Task 1: More animations from both sprite importers

**Files:**
- Create: `src/animations.json`
- Modify: `src/importer.ts:18`, `scripts/import-assets.py:48`, `scripts/upgrade-training.ts`
- Test: `tests/importer.test.ts`

**Interfaces:**
- Produces: `src/animations.json`, a JSON array of names; `export const OPTIONAL_ANIMATIONS:string[]` in `src/importer.ts`.

- [ ] **Step 1: Write the failing test**

```ts
test('every animation that moves, rest and scenes need is requested once',()=>{
 for(const name of ['Shoot','Strike','Swing','Double','Hop','Charge','Rotate','Hurt','Sit','Eat','LookUp','Nod','Faint','Trip'])assert.ok(OPTIONAL_ANIMATIONS.includes(name),name);
 assert.equal(new Set(OPTIONAL_ANIMATIONS).size,OPTIONAL_ANIMATIONS.length);
 for(const required of ['Idle','Walk','Attack','Sleep'])assert.ok(!OPTIONAL_ANIMATIONS.includes(required),required);
});
```

- [ ] **Step 2: Run** `npx tsx --test tests/importer.test.ts`. Expected: FAIL, `OPTIONAL_ANIMATIONS` is not exported.

- [ ] **Step 3: Create `src/animations.json`** with exactly:

```json
["Shoot","Strike","QuickStrike","MultiStrike","SpAttack","Hurt","Swing","Double","Hop","Charge","Rotate","EventSleep","Eat","Sit","Nod","LookUp","Trip","Faint","DeepBreath","Pose"]
```

- [ ] **Step 4: Use it in both importers.** `src/importer.ts` exports it as `OPTIONAL_ANIMATIONS` in place of the list derived from `COMBAT_ACTIONS`. `scripts/import-assets.py` reads the same file. Both keep only names present in the sprite's `AnimData.xml`. The Substitute still imports `Idle` and `Hurt` only. `COMBAT_ACTIONS` in `src/training.ts` does not change.

- [ ] **Step 5: Make `scripts/upgrade-training.ts` call `loadTypes(root)`** before its loop, so `game/types.json` exists for Task 3.

- [ ] **Step 6: Refresh the ignored development pack.** Run `npm run import:assets`. On 28 December 2026 it held exactly the 12 roster Pokémon, which this command recreates. If it holds others by then, use `npm run import:training` followed by `npm run import:scenery` instead, so none are lost.

- [ ] **Step 7: Run** `npx tsx --test tests/importer.test.ts tests/assets.test.ts`. Expected: PASS, including the existing test that both importers produce identical Eevee metadata, and the provenance test that failed before this stage because 71 scenery sources were missing.

- [ ] **Step 8: Commit** `Import the animations that moves and rest poses use`.

---

### Task 2: Decode moves and effects

**Files:**
- Create: `scripts/rescue_moves.py`, `scripts/test_rescue_moves.py`
- Modify: `scripts/import_scenery.py`

**Interfaces:**
- Consumes: `fetch(cache, url)` from `scripts/rescue_maps.py`.
- Produces: `export(out, cache) -> {"sources": [{"url","sha256"}], "files": [str]}`, which writes `out/moves.json` and `out/<effect id>.png`. The import stores them under `moves/` in the pack.

`moves.json` has this shape, which Task 3 validates:

```json
{
  "version": 1,
  "revision": "013475aa04f5be3191e5527c186d9bfceae7cae0",
  "credit": "Pokemon Mystery Dungeon: Red Rescue Team; original move effects and move data, decoded from pinned pret/pmd-red. Local reference only.",
  "effects": {"333": {"file": "moves/333.png", "w": 32, "h": 16, "rows": 8, "durations": [[2, 2]], "origin": [16, 8], "attach": "head", "loop": true}},
  "moves": {"WATER_GUN": {"name": "Water Gun", "type": "water", "power": 5, "body": "Shoot", "attack": "21", "hit": "334", "projectile": "333", "arc": false}},
  "learnsets": {"0007": ["BUBBLE", "WATER_GUN"]},
  "byType": {"water": ["BUBBLE", "WATER_GUN"]}
}
```

- `durations` has one list per row, in 1/60 seconds. Shorter rows are padded with transparent cells in the image, not in the list.
- `origin` is the pixel in each cell that sits on the attachment point. One crop box covers every frame and row of an effect.
- `cast` (from `unk0`), `attack` (`unk2`), `hit` (`unk4`) and `projectile` (`unk6`) are left out when the entry is 0, blank or a background.
- `body` maps `unk10`: 1 Attack, 2 Strike, 3 Shoot, 8 Swing, 9 Double, 10 Hop, 11 Charge, 12 Rotate, 98 and 99 Rotate, anything else Attack.
- `moves` holds every move that appears in any learnset (`levelUpMoves` or `HMTMMoves`). `learnsets` holds level-up moves only, without repeats, in game order. `byType` holds moves with power of at least 3 and at least one of `attack`, `hit` or `projectile`, from weakest to strongest. Power is `basePower`; the game stores 2 for most moves that do no damage.

- [ ] **Step 1: Write failing tests** in `scripts/test_rescue_moves.py`, using small made-up C and palette text:

| Test | Asserts |
| --- | --- |
| `test_pose_uses_tile_order_and_flips` | An 8 × 16 pose with horizontal flip places known tile pixels at the expected coordinates |
| `test_palette_14_is_own_and_others_are_shared` | The same frame is green with palette 14 and red with palette 3 |
| `test_directional_effect_has_eight_rows` | 8 sequences give `rows == 8`; 3 sequences give `rows == 1` using `animId` |
| `test_background_and_blank_effects_are_left_out` | A move pointing at `animType` 4 and at an all-transparent effect has neither `hit` nor `projectile` |
| `test_moves_match_by_id_not_name` | A `move_data` entry named `MonsterCategoryBite` at the hexadecimal ID of `MOVE_BITE` supplies Bite's power |
| `test_unparsed_table_is_an_error` | An effect table with fewer than 448 entries raises `ValueError` |

- [ ] **Step 2: Run** `python -m unittest test_rescue_moves` in `scripts/`. Expected: ERROR, no module `rescue_moves`.

- [ ] **Step 3: Implement `export(out, cache)`.** GBA sprite pieces carry position in `flags1 & 0x3ff` (y, minus 512) and `flags2 & 0x1ff` (x, minus 256), shape in `flags1 >> 14`, size in `flags2 >> 14`, flips in `flags2 & 0x1000` and `0x2000`, and first tile in `flags3 & 0x3ff`. Draw pieces last to first. The effect's palette replaces the piece's own. Add each `ax_anim` frame's `offset`. The working throwaway version is `fx.py` and `moves.py` in the session scratchpad's `spike` folder; rewrite it to the repository's rules rather than copying it.

- [ ] **Step 4: Run the tests again.** Expected: 6 passed.

- [ ] **Step 5: Call it from `import_scenery(out, manifest)`.** Set `manifest["moves"]="moves/moves.json"` and add receipts for each downloaded source (under `sources/moves/`) and each written file, in the same form as the maps.

- [ ] **Step 6: Run** `npm run import:scenery`. Expected: it finishes, `assets/local/moves/moves.json` has at least 200 effects, `learnsets["0007"]` contains `WATER_GUN` and `learnsets["0133"]` contains `BITE`.

- [ ] **Step 7: Look at the result.** Render one middle frame of 40 moves of different types into the scratchpad and check colours and shapes by eye. Fix wrong ones at their cause before continuing.

- [ ] **Step 8: Commit** `Decode move effects and learnsets into the local pack`.

---

### Task 3: Load move data safely

**Files:**
- Create: `src/moves.ts`, `tests/moves.test.ts`
- Modify: `src/world.ts` (`Pack`), `src/assets.ts` (`loadPack`), `src/gamedata.ts`

**Interfaces:**
- Produces in `src/moves.ts`:

```ts
export interface Effect {file:string;w:number;h:number;rows:number;durations:number[][];origin:number[];attach:'head'|'body'|'ground';loop:boolean}
export interface Move {name:string;type:string;power:number;body:string;cast?:string;attack?:string;hit?:string;projectile?:string;arc:boolean}
export interface MoveData {version:1;revision:string;credit:string;effects:Record<string,Effect>;moves:Record<string,Move>;learnsets:Record<string,string[]>;byType:Record<string,string[]>}
export function parseMoves(value:unknown):MoveData
```

- `Pack` gains `moves?:MoveData`, `movesError?:string` and `types?:GameTypes`. In the manifest file `moves` is a path; `loadPack` replaces it with the data.
- `src/gamedata.ts` gains `cachedTypes(root:string):Promise<GameTypes>`: the valid contents of `game/types.json`, or `{}` when the file does not exist. It never uses the network.

- [ ] **Step 1: Write failing tests:**

```ts
test('move data with an unknown effect, bad geometry or unsafe path is rejected',()=>{
 assert.equal(parseMoves(valid()).moves.EMBER.hit,'317');
 for(const spoil of [(d:any)=>{d.moves.EMBER.hit='999';},(d:any)=>{d.effects['317'].w=0;},(d:any)=>{d.effects['317'].file='../x.png';},(d:any)=>{d.learnsets['0004']=['NOPE'];},(d:any)=>{d.effects['317'].durations=[[0]];},(d:any)=>{d.version=2;}]){
  const data=valid();spoil(data);assert.throws(()=>parseMoves(data));
 }
});
test('a damaged move file or missing strip leaves the pack usable and says why',async()=>{ … });
test('a pack without move data loads as before',async()=>{ … });
```

`valid()` returns a two-move fixture. The two pack tests build a temporary pack as `tests/importer.test.ts` does. They assert `pack.sprites.length===1` and `pack.moves===undefined`. The first also asserts that `movesError` contains `Move effects unavailable`, once for invalid JSON and once for a deleted strip. The second asserts `movesError===undefined`.

- [ ] **Step 2: Run** `npx tsx --test tests/moves.test.ts`. Expected: FAIL, module not found.

- [ ] **Step 3: Implement.** Limits: cells 1–192 pixels, rows 1 or 8, 1–128 frames per row, durations 1–600, strip size `w × longest row` by `h × rows`, at most 512 effects and 512 moves. `loadPack` checks every strip's PNG header with the existing `header()` helper.

- [ ] **Step 4: Show `movesError`** as a line in the Connections tab.

- [ ] **Step 5: Run** the tests again, then `npm run typecheck`. Expected: PASS, exit 0.

- [ ] **Step 6: Commit** `Load move data without letting a damaged file disable the guild`.

---

### Task 4: Choose each Pokémon's moves

**Files:**
- Modify: `src/moves.ts`
- Test: `tests/moves.test.ts`

**Interfaces:**
- Consumes: `MoveData`, `GameTypes`, `Species`.
- Produces:

```ts
export interface MoveSet {ordinary:Move[];strong:Move}
export function movesFor(species:Pick<Species,'dex'|'element'>,data:MoveData,types?:GameTypes):MoveSet|undefined
```

Rules:

1. Candidates are the species' learnset moves with power of at least 3.
2. With none, use `byType` for each of its types from `types`, or its `element` if types are unknown. `fairy` reads the `normal` list.
3. `strong` is the highest-power candidate with an effect, or the highest-power one if none has an effect. "With an effect" means it has `attack`, `hit` or `projectile`.
4. `ordinary` is up to three others. Moves with effects come first, spread evenly from weak to strong: for `k` picks from `n` moves, pick `i` is at `round(i × (n − 1) / (k − 1))`. Moves without effects fill the remaining places. If nothing is left, it is `[strong]`.
5. For type lists, start the spread at `dex % list length`, so two Pokémon of one type differ.
6. With no candidates at all, return `undefined`.

Rule 4 refines the spec, which asks for moves with a decodable effect. Eevee's only such attack is Bite, so on its own that rule would leave Eevee repeating one move.

- [ ] **Step 1: Write failing tests:**

| Test | Asserts |
| --- | --- |
| `Charmander uses its own learnset` | `strong.name==='Flamethrower'`; every ordinary move is in its learnset; Growl is absent |
| `Eevee mixes Bite with moves that have no effect` | `strong.name==='Bite'`; ordinary includes Tackle |
| `Abra falls back to Psychic moves` | Its learnset has no attacks; every chosen move has type `psychic` |
| `Froakie and Sobble differ` | Both use water moves; their ordinary lists are not equal |
| `Diancie uses its types, not its stored element` | With types `rock` and `fairy`, every move is `rock` or `normal` |
| `a mega form uses its species' learnset` | Dex 6 gives the same set whatever the form |
| `nothing usable gives undefined` | Empty learnset and `byType` |

- [ ] **Step 2: Run** the file. Expected: FAIL, `movesFor` is not exported.
- [ ] **Step 3: Implement `movesFor`.**
- [ ] **Step 4: Run** the file. Expected: PASS.
- [ ] **Step 5: Commit** `Choose moves from learnsets, or by type for newer Pokémon`.

---

### Task 5: What a move looks like at each moment

**Files:**
- Create: `src/battle.ts`, `tests/battle.test.ts`

**Interfaces:**
- Consumes: `Move`, `MoveSet`, `MoveData`, `Species`.
- Produces:

```ts
export type Stance='ordinary'|'strong';
export interface EffectPlay {id:string;at:'user'|'target'|'flight';elapsed:number;progress:number}
export interface Play {body:string;bodyElapsed:number;acting:boolean;effects:EffectPlay[];hurt:boolean;hurtTime:number;length:number}
export function nextMove(set:MoveSet,stance:Stance,turn:number):Move
export function playMove(species:Pick<Species,'animations'>,move:Move,data:MoveData,stance:Stance,elapsed:number):Play
```

Timeline in milliseconds: the preparation runs first, then the body animation. At the body's hit frame, `attack` starts on the user and `projectile` leaves. The projectile flies for 220. On impact, `hit` starts on the target and `hurt` holds for 230. Without a projectile, impact is at the hit frame.

- Preparation is the length of `cast`, if there is one. A `strong` move first plays the `Charge` animation once if the sprite has it, and lasts until both are done.
- `length` is the end of the last thing shown plus 500, and at least 1600.
- A non-looping effect plays once. A looping one repeats only while in flight, or for one pass elsewhere. No effect lasts longer than 2000.
- `body` falls back from the move's animation to `Attack`.
- `nextMove` returns `strong` for the strong stance, otherwise `ordinary[turn % ordinary.length]`.

- [ ] **Step 1: Write failing tests.** The fixture's `Attack` and `Charge` have durations `[6,6,6]` and hit frame 1, so 300 ms with the hit at 100 ms. Every effect has `[[6,6]]`, so 200 ms.

```ts
test('a projectile leaves at the native hit frame and lands before the target reacts',()=>{
 const at=(ms:number)=>playMove(species,waterGun,data,'ordinary',ms);
 assert.deepEqual(at(99).effects,[]);
 assert.deepEqual(at(100).effects.map(e=>[e.at,e.elapsed]),[['user',0],['flight',0]]);
 assert.equal(at(210).effects.find(e=>e.at==='flight')!.progress,.5);
 assert.equal(at(319).hurt,false);assert.equal(at(320).hurt,true);
 assert.deepEqual(at(320).effects.map(e=>e.at),['target']);
 assert.equal(at(550).hurt,false);assert.equal(at(0).length,1600);
});
test('a strong move charges first',()=>{
 assert.equal(playMove(species,waterGun,data,'strong',299).body,'Charge');
 assert.equal(playMove(species,waterGun,data,'strong',300).body,'Attack');
 assert.equal(playMove(species,waterGun,data,'strong',620).hurt,true);
});
test('a cast effect delays the body',()=>{
 assert.equal(playMove(species,withCast,data,'ordinary',199).acting,false);
 assert.equal(playMove(species,withCast,data,'ordinary',200).acting,true);
});
test('missing animations fall back to Attack',()=>{
 const plain={animations:{Attack:animation}};
 assert.equal(playMove(plain,{...waterGun,body:'Swing'},data,'strong',0).body,'Attack');
});
test('stances pick from the set in turn',()=>{
 assert.equal(nextMove(set,'strong',5),set.strong);
 assert.deepEqual([0,1,2,3].map(n=>nextMove(set,'ordinary',n)),[...set.ordinary,set.ordinary[0]]);
});
```

- [ ] **Step 2: Run** `npx tsx --test tests/battle.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement `src/battle.ts`** without canvas or DOM types.
- [ ] **Step 4: Run** the file. Expected: PASS.
- [ ] **Step 5: Commit** `Time moves from native hit frames and effect durations`.

---

### Task 6: Draw moves in the guild

**Files:**
- Modify: `src/webview/app.ts` (`actors`, `draw`, credits)
- Test: `tests/training-browser.mjs`

**Interfaces:**
- Consumes: `movesFor`, `nextMove`, `playMove`, `Pack.moves`, `Pack.types`.
- Produces: each entry in `canvas.dataset.training` gains `move?:string` and `effects?:string[]`, where an effect reads `<at>:<id>`.

Behaviour:

- `running` uses the strong stance; `editing` and `working` use the ordinary one.
- Each actor keeps its current move and that move's elapsed time. The next move is chosen only when the current one reaches `length`, using the activity at that moment.
- Attention, uncertain status, leaving the station, Quiet mode and reduced motion clear the move at once.
- An effect is drawn with its `origin` on the attachment point: `head` uses the frame's head anchor, `ground` the ground anchor, `body` the midpoint of the two. A flight effect moves in a straight line from the user's head to the Substitute's body; with `arc`, it also rises by `sin(π × progress) × 16` pixels.
- Eight-row effects use the actor's direction. An effect whose image has not loaded is not drawn; the Pokémon always is.
- Without `pack.moves`, or when `movesFor` returns `undefined`, the existing `trainingAt` path and `MOVE_COLORS` particles run unchanged.

- [ ] **Step 1: Extend `tests/training-browser.mjs`** with failing checks:
  - Squirtle, editing: within 14 s a frame reports a water move with a `target:` effect.
  - Charmander, running: a frame reports `move:'Flamethrower'`, and an earlier one has action `Charge`.
  - Switching Charmander to editing mid-move keeps `Flamethrower` until it ends, then shows a different move.
  - An approval during a move gives `effects` empty and action `Idle` in the next reported frame.
  - With `moves` removed from the pack that the page boots with, the existing QuickStrike, MultiStrike and SpAttack checks pass.
- [ ] **Step 2: Run** `npm run build && npm run test:training`. Expected: FAIL on the first new check.
- [ ] **Step 3: Implement the drawing.** Put effect drawing in its own function beside `dummy()`.
- [ ] **Step 4: Add the move credit** from `pack.moves.credit` to the Credits tab.
- [ ] **Step 5: Run** `npm run build && npm run test:training && npm run test:browser && npm run test:widget`. Expected: PASS. View the saved screenshots and confirm that effects sit on the Pokémon and the Substitute.
- [ ] **Step 6: Commit** `Show each Pokémon's own moves with the game's effects`.

---

### Task 7: Livelier rest

**Files:**
- Create: `src/rest.ts`, `tests/rest.test.ts`
- Modify: `src/webview/app.ts`

**Interfaces:**
- Produces: `restAction(species:Pick<Species,'animations'>,restingFor:number,seed:number):{action:string;elapsed:number}`

Rules: a cycle lasts 12,000 ms, 8,000 of `Idle` and then 4,000 of one pose. Poses are those of `Sit`, `Eat`, `LookUp`, `DeepBreath`, `Pose` that the sprite has, taken in turn and offset by `seed`, so neighbours do not match. With none, it is always `Idle`. After 60,000 ms it is `EventSleep`, or `Sleep` without it. `elapsed` restarts with each pose.

This replaces the current switch to `Sleep` 30 seconds after the last event. An agent that still wanders in its first 45 seconds plays rest poses only while standing still. Agents that need you keep `Idle`.

- [ ] **Step 1: Write failing tests** for: `Idle` at 7,999 and a pose at 8,000; two different seeds giving different poses; a sprite with only the required animations staying `Idle` and then using `Sleep` at 60,000; `EventSleep` preferred when present.
- [ ] **Step 2: Run** `npx tsx --test tests/rest.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement it and use it in `draw`** for agents that are idle, not walking and not in need of attention. Seed it with the actor's slot.
- [ ] **Step 4: Run** the test, then `npm run build && npm run test:browser`. Expected: PASS.
- [ ] **Step 5: Commit** `Let resting Pokémon sit, eat and look around`.

---

### Task 8: Documentation and full check

**Files:**
- Modify: `README.md`, `ARCHITECTURE.md`, `docs/SETUP.md`, `docs/ATTRIBUTION.md`, `docs/IMPLEMENTATION.md`

- [ ] **Step 1: Document** what the moves mean (decoration, never success), how an existing pack is upgraded (`npm run import:training`, then `npm run import:scenery`, each with `-- --output <pack>`), the new sources and credits, and the new modules.
- [ ] **Step 2: Measure** the added pack size, the manifest size and the time for the full guild to draw its first frame with 55 Pokémon, before and after. Record the figures in `docs/IMPLEMENTATION.md`. If the first frame is more than 200 ms slower, stop and report it.
- [ ] **Step 3: Run everything:** `npm run check`, `npm run test:browser`, `npm run test:training`, `npm run test:widget`, `npm run test:native`, `npm run test:extension`, `npm run test:package`, and `python -m unittest test_rescue_moves test_rescue_scenery` in `scripts/`. Expected: all exit 0.
- [ ] **Step 4: Confirm** that `git status` and the packaged VSIX contain no artwork, `moves.json` or game data.
- [ ] **Step 5: Commit** `Document moves, effects and pack upgrades`, then open a pull request for the owner.

Upgrading the owner's own pack in `~/.pmd-agents/assets` is not part of this plan. Ask first, and back it up.
