# Stage 2: Dungeon, Terrain and Second Screen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Working agents leave the base for a generated dungeon floor, move over terrain that suits them, battle wild Pokémon, and can be found with one click.

**Architecture:** Importers add tilesets, movement types and wild Pokémon to the local pack. The extension host owns one expedition (dungeon, seed, size) and sends it in the snapshot. Pure modules generate the floor, route, simulate the crew and direct the camera; the webview only draws and handles input. Base movement stays where it is today.

**Tech Stack:** TypeScript, node:test through tsx, Canvas 2D, Playwright, Python 3 with Pillow.

**Spec:** `docs/superpowers/specs/2026-12-28-living-dungeon-design.md`

## Global Constraints

- Sources stay pinned: pmd-red `013475aa04f5be3191e5527c186d9bfceae7cae0`, SpriteCollab `47e5b9920bc5b2b491c53b18076300dc6813f103`, PokeAPI data `c80757193bd0889054e36f4209762360bdaa4b95`.
- Artwork and game data go only to the local pack, with source URL, SHA-256 and credit. Nothing from them enters Git or the VSIX.
- A pack without dungeon data behaves exactly as it does now, Substitute included. Connections says how to add dungeons.
- Views receive event categories only.
- Labels, cards and markers update at once. Animations never delay them.
- Quiet mode and reduced motion: agents appear in the right place, the camera cuts, nothing animates.
- A floor is at most 56 × 32 tiles of 24 px.
- No comments or docstrings in new or changed lines (`CLAUDE.md`). No Claude attribution in commits or pull requests (`tasks/lessons.md`).
- `npm run check` exits 0 before the stage is finished.
- Work on branch `feat/stage-2-dungeon`. Do not publish a release.

## Not in this stage

Errors and traps, partners, to-dos, web search, failed and interrupted scenes, deeper floors and sound. Until stage 3 the label reads `<dungeon> · Floor 1`, and a failed turn returns to base with `!`.

## Review Focus

1. More agents join than the floor was sized for (12 on a small floor): each still gets its own place and none overlaps another's battle. (Task 5)
2. A new expedition starts, or the pack is reloaded, while agents are inside or walking out: nobody is lost between the two places. (Task 7)
3. The agent you picked ends or is detached: the camera returns to Auto instead of staring at an empty room. (Task 6)
4. A tileset image or a wild sprite fails to load: the agent is still drawn, on a plain floor or against the Substitute, and the guild is not covered by an error. (Task 7)
5. The turn finishes and a new prompt arrives while the agent is still walking to the stairs: it turns round instead of jumping. (Task 5)

## Game data facts

Checked against the pinned files on 28 December 2026.

- `data/dungeon_sbin.s` holds the tilesets. A file may be wrapped in `SIRO`, whose first pointer is the data, and compressed as `AT4P`. The repository has no AT4P decoder yet, so Task 1 adds one to `scripts/rescue_dungeons.py`.
- Tileset `n` uses `fon`, `cel` and `cex` of `gUnknown_8108EC0[n]` (`src/dungeon_info.c`), but its own `pal` and `canm`.
- `cel` is 250 chunks of 9 u16 tile entries (tile `&0x3ff`, flips `0x400`/`0x800`, palette `>>12`), each chunk 24 × 24 px. `cex` maps `variant + mask*3` to a chunk; variant is 0, 1 or 2, and a random 3 counts as 0.
- Mask bits 0–7 are S, SE, E, NE, N, NW, W, SW. A wall sets a bit where the neighbour is wall. Ground adds `0x200` and sets a bit where the neighbour is not wall. A pool adds `0x100` and sets a bit where the neighbour is a pool. Outside the floor counts as wall.
- `canm` holds 32 entries for colours 160–191: colour count, duration in ticks, colours. Only palettes 10 and 11 animate, so 47–124 of about 200 used chunks need frames.
- `data/dungeon/trappat.inc`: 29 pictures of 9 tiles after a 4-byte header. Picture 22 is stairs down, 23 stairs up. Both use the first 16 colours of `gUnknown_84F4520` in the same file.
- `data/dungeon/<Name>/main_data.inc`: one `.byte` row per floor, third byte is the tileset. `pokemon_found.json`: `tables[].pokemon[]` with `species` and `probability`; 0 means it does not spawn.
- `data/monster/monster_data.json`: `movementType` is `MOVEMENT_TYPE_WATER` (81), `_LAVA` (27), `_CHASM` (78), `_WALL` (8) or absent (230). `dexInternal[0]` is the National Dex number.
- Measured in a trial: ten tilesets with animation take 0.7 MB. Building a full floor image takes 15 ms once; drawing it with 80 animated tiles and 16 sprites takes 0.4 ms a frame.

### Dungeons in this release

| Id | Name | Tileset | Pools |
| --- | --- | --- | --- |
| `tinywoods` | Tiny Woods | 14 | water |
| `thunderwavecave` | Thunderwave Cave | 50 | water |
| `mtsteel` | Mt. Steel | 39 | water |
| `sinisterwoods` | Sinister Woods | 41 | water |
| `silentchasm` | Silent Chasm | 2 | water |
| `greatcanyon` | Great Canyon | 44 | water |
| `mtblaze` | Mt. Blaze | 46 | lava |
| `frostyforest` | Frosty Forest | 36 | water |
| `skytower` | Sky Tower | 35 | sky |
| `stormysea` | Stormy Sea | 49 | water |

Each uses its four most frequent wild species, counted by the tables they appear in, ties broken by order of appearance. That is at most 40.

## File Structure

| File | Responsibility |
| --- | --- |
| `scripts/rescue_dungeons.py`, `scripts/test_rescue_dungeons.py` (new) | Tilesets, stairs, movement types and spawn lists into `dungeons/` in the pack |
| `scripts/import-wild.ts` (new) | Wild Pokémon sprites into the pack |
| `src/dungeons.ts` (new) | Dungeon data types, validation, `crossingOf` |
| `src/floor.ts` (new) | Seeded floors, tile masks and routes |
| `src/expedition.ts` (new) | When an expedition starts and ends |
| `src/crew.ts` (new) | Which scene an agent is in, and the simulation inside the dungeon |
| `src/camera.ts` (new) | Who the camera follows, where it is, edge markers |
| `src/webview/dungeon.ts` (new) | Drawing floors, pools, stairs, swimmers and floaters |
| `src/webview/cards.ts` (new) | The second screen |
| `src/webview/app.ts`, `style.css`, `src/extension.ts`, `src/assets.ts`, `src/world.ts`, `src/importer.ts`, `scripts/import_scenery.py` | Connect the above |

---

### Task 1: Dungeon artwork and data

**Files:** Create `scripts/rescue_dungeons.py`, `scripts/test_rescue_dungeons.py`. Modify `scripts/import_scenery.py`.

**Interfaces:**
- Produces `export(out, cache) -> {'files':[name], 'sources':[{url,sha256,file}]}`, the shape `rescue_moves.export` returns, and `dungeons/dungeons.json`:

```ts
{version:1,revision:string,credit:string,
 dungeons:{id:string,name:string,tileset:string,pools:'water'|'lava'|'sky',wild:number[]}[],
 tilesets:Record<string,{file:string,columns:number,still:number,live:number,frames:number,frameMs:number,lookup:number[]}>,
 stairs:string,
 movement:Record<string,'walk'|'swim'|'lava'|'float'>,
 levitates:number[]}
```

- A tileset PNG is a grid of 24 px cells, `columns` wide: first `still` static chunks, then `live` chunks of `frames` consecutive cells. `lookup` has 2304 entries, `mask*3+variant` → chunk number; a number ≥ `still` is a live chunk.
- Frames: the step is the shortest duration in `canm`; the loop is the longest cycle, at most 32 frames. Each colour is sampled at its own speed, so a colour with another period may jump once per loop.
- `movement` uses four-digit dex keys and covers every Generation 1–3 species, `walk` included. `_CHASM` and `_WALL` become `float`. The first record wins when several share a dex number.
- `levitates` lists the dex numbers with ability 26 in PokeAPI's `pokemon_abilities.csv`.
- The manifest gains `dungeons:'dungeons/dungeons.json'` and receipts.

- [ ] **Step 1: Write failing tests** with synthetic data: a short AT4P stream with a literal, a copy and a repeated-nibble command decodes to known bytes; mask→chunk lookup keeps variant order; a chunk using palette 10 becomes live and one using palette 3 stays still; two colours with cycles of 4×6 and 2×12 ticks give 4 frames at 100 ms; `_WALL` and `_CHASM` map to `float` and an absent type to `walk`; spawn counting skips probability 0, keeps four and breaks ties by order.
- [ ] **Step 2: Run** `python -m unittest test_rescue_dungeons` in `scripts/`. Expected: FAIL, no module.
- [ ] **Step 3: Implement** the exporter and call it from `import_scenery` beside the move export.
- [ ] **Step 4: Run** the unit tests, then `npm run import:scenery` on `assets/local`. Expected: 10 tilesets, 10 dungeons, at most 40 wild species; Pidgey `walk`, Squirtle `swim`, Charizard `lava`, Butterfree, Gyarados and Gengar `float`.
- [ ] **Step 5: Look** at one rendered sample floor per tileset. Expected: walls, edges and pools join without seams, and `skytower` shows sky.
- [ ] **Step 6: Commit** `Decode dungeon tilesets, movement types and spawn lists into the local pack`.

### Task 2: Wild Pokémon

**Files:** Create `scripts/import-wild.ts`. Modify `src/importer.ts`, `package.json` (`"import:wild": "tsx scripts/import-wild.ts"`). Test `tests/importer.test.ts`.

**Interfaces:**
- `ImportRequest` gains `optional?:string[]`, default `OPTIONAL_ANIMATIONS`.
- `writeImport(root,result,validate,list:'sprites'|'wild'='sprites')` replaces the entry in that manifest list.
- Wild entries have id `wild-<dex, 4 digits>` and `optional:['Hurt','Faint']`. The script takes `--output`, reads the dex list from `dungeons/dungeons.json`, skips species already imported at the pinned revision, reports and skips one that fails validation, and stops on a failed download so it can be run again.

- [ ] **Step 1: Write failing tests:** a request with `optional:['Hurt']` imports exactly Idle, Walk, Attack, Sleep and Hurt; writing to `wild` leaves `sprites` unchanged and a second write does not duplicate.
- [ ] **Step 2: Run** `npx tsx --test tests/importer.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement**, then run `npm run import:wild` on `assets/local`.
- [ ] **Step 4: Run** the test. Expected: PASS, with at most 40 `wild` entries that each have credits.
- [ ] **Step 5: Commit** `Import wild Pokémon for the dungeons`.

### Task 3: Load dungeon data and decide who can cross what

**Files:** Create `src/dungeons.ts`, `tests/dungeons.test.ts`. Modify `src/assets.ts`, `src/world.ts`, `tests/fixtures.ts`.

**Interfaces:**

```ts
export type Pools='water'|'lava'|'sky';
export type Crossing='walk'|'swim'|'lava'|'float';
export interface DungeonData {/* the Task 1 shape */}
export function parseDungeons(value:unknown):DungeonData
export function crossingOf(species:Pick<Species,'dex'|'element'>,data:DungeonData,types?:GameTypes):Crossing
export function crosses(crossing:Crossing,pools:Pools):boolean
```

- `Pack` gains `dungeons?:DungeonData`, `dungeonsError?:string`, `wild?:Species[]`. Damaged data sets `dungeonsError` to `'Dungeons unavailable: …'` and leaves the rest of the pack working, as `moves` does. A damaged wild entry is dropped on its own.
- `crossingOf`: the `movement` record wins. Otherwise, using `types[dex]` or `element`: `flying` or in `levitates` → `float`; `water` → `swim`; `fire` → `lava`; else `walk`.
- `crosses`: `swim` water only, `lava` lava only, `float` all three, `walk` none.

- [ ] **Step 1: Write failing tests** for: Eevee, Bulbasaur and Pidgey walk; Squirtle, Totodile and Dratini swim; Charmander, Charizard and Torchic cross lava; Butterfree, Zubat, Gyarados and Latias float; Rowlet and Yveltal float, Froakie swims, Ceruledge crosses lava, Appletun walks; a mega form uses its species' record; the full `crosses` table; a pack with no, valid and damaged dungeon data; a lookup entry beyond the sheet, a path outside `dungeons/` and an unknown tileset are rejected.
- [ ] **Step 2: Run** `npx tsx --test tests/dungeons.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** with the limits style of `parseMoves` (at most 32 dungeons, 32 frames, cells of 24 px).
- [ ] **Step 4: Run** the test and `tests/assets.test.ts`. Expected: PASS.
- [ ] **Step 5: Commit** `Load dungeon data and decide which Pokémon cross which terrain`.

### Task 4: Floors, routes and the expedition

**Files:** Create `src/floor.ts`, `src/expedition.ts`, `tests/floor.test.ts`, `tests/expedition.test.ts`. Modify `src/extension.ts`.

**Interfaces:**

```ts
export const TILE=24;
export type FloorSize='small'|'medium'|'large';
export const WALL=0,GROUND=1,POOL=2;
export interface Tile {x:number;y:number}
export interface Room {x:number;y:number;w:number;h:number}
export interface Floor {w:number;h:number;tiles:Uint8Array;rooms:Room[];stairs:Tile;sites:Tile[]}
export function generateFloor(seed:number,size:FloorSize):Floor
export function maskAt(floor:Floor,x:number,y:number):number
export function route(floor:Floor,from:Tile,to:Tile,overPools:boolean):Tile[]
export function sizeFor(agents:number):FloorSize

export interface ExpeditionState {dungeon:string;floor:number;seed:number;size:FloorSize}
export class Expedition {
 constructor(random?:()=>number)
 update(team:Pick<Agent,'activity'>[],dungeons:string[]):ExpeditionState|undefined
}
```

- Sizes: small 28 × 20 with 2 × 2 rooms, medium 42 × 26 with 3 × 2, large 56 × 32 with 4 × 3. `sizeFor`: 1–2 small, 3–5 medium, 6 or more large.
- Rooms are at least 7 × 5 tiles, with two tiles of wall at the floor's edge. Neighbouring rooms are joined by corridors one tile wide so that all connect; one or two further corridors make loops.
- Pools are blobs grown from walls between rooms. They only replace walls, so ground never depends on them.
- `sites` are ground tiles in rooms whose right-hand neighbour is also ground, at least four columns or two rows apart: at least two per room. `stairs` is a room tile that is no site.
- `route` returns the shortest path in tiles, `from` excluded, with diagonal steps only when both side tiles can be crossed. The random generator is seeded; `Math.random` is not used.
- `Expedition`: starts when a team member is not `idle`, ends when all are, and never picks the same dungeon twice in a row while another exists. Size is `sizeFor(team.length)` at the start and does not change. `floor` is 1. With no dungeons it returns `undefined`.
- The host passes attached, not ended agents without terminals linked to a chat, and adds `expedition` to the snapshot.

- [ ] **Step 1: Write failing floor tests:** 2,000 seeds at each size, where every room, site and the stairs connect by ground alone; the same seed gives the same floor and two seeds differ; at least 90% of floors have a pool; for 200 seeds a route without pools never touches one, a route with pools is never longer, and no route cuts a corner; `maskAt` for a lone ground tile is `0x200` and for a pool inside a pool `0x1ff`.
- [ ] **Step 2: Write failing expedition tests:** start, unchanged while anyone works, end, a new seed next time, no repeated dungeon, size fixed when agents join, `undefined` without dungeons.
- [ ] **Step 3: Run** both files. Expected: FAIL, modules not found.
- [ ] **Step 4: Implement** both modules and the snapshot field. The 6,000-floor test must finish within 20 s.
- [ ] **Step 5: Run** both files and `npm run typecheck`. Expected: PASS.
- [ ] **Step 6: Extend `tests/extension.ts`:** with a dungeon pack, a working agent puts `expedition` in the snapshot, and an event that carries a prompt, command and path leaves none of them in it.
- [ ] **Step 7: Commit** `Generate dungeon floors and share one expedition with every view`.

### Task 5: The crew

**Files:** Create `src/crew.ts`, `tests/crew.test.ts`.

**Interfaces:**
- Consumes `Floor`, `route`, `crossingOf`, `crosses`, `movesFor`, `nextMove`, `playMove`.
- Produces:

```ts
export type Act='rest'|'explore'|'scout'|'battle'|'wait';
export interface Scene {place:'base'|'dungeon';act:Act;stance:Stance;faded:boolean}
export function sceneOf(agent:Agent,uncertain:boolean):Scene
export interface Foe {species?:Species;state:'idle'|'hurt'|'fainting';elapsed:number}
export interface Member {id:string;p:Point;tile:Tile;direction:number;walking:boolean;overPool:boolean;scene:Scene;leaving:boolean;play?:Play&{move:Move};foe?:Foe;elapsed:number}
export class Crew {
 constructor(floor:Floor,pools:Pools,pack:Pack,wild:Species[])
 readonly members:Map<string,Member>
 sync(team:{agent:Agent;species:Species;uncertain:boolean}[]):void
 step(delta:number):void
 settle():void
}
```

| Agent | Place | Act |
| --- | --- | --- |
| `idle` | base | `rest` |
| `working` | dungeon | `explore`: room to room, 600 ms pause at each |
| `reading` | dungeon | `scout`: points in its current room, `LookUp` or `Idle` for 1,200 ms at each |
| `editing` | dungeon | `battle`, ordinary |
| `running` | dungeon | `battle`, strong |
| approval or input | base if `idle`, else dungeon | `wait`, facing the viewer |
| error | base | `wait` |
| uncertain | base if `idle`, else dungeon | `wait`, `faded` |

- New members start on the stairs. A member whose scene is at the base sets `leaving`, walks to the stairs and is then removed; if work resumes first, it turns round from where it is.
- Speed is 72 px/s, and 120 px/s when leaving. Movement is along `route` for the species' crossing.
- A battle takes the nearest free site by route length and keeps it while fighting. With none free, it uses a free ground tile that has ground to its right. The foe stands 29 px to the right.
- The foe faints after three landed moves, plays `Faint` (else `Hurt`), and another arrives 600 ms later. It is chosen from the dungeon's wild list without any species on the team; if none is left, from the other dungeons' lists; without wild sprites it is the Substitute (`species` undefined).
- A current move finishes when the activity changes; the newest scene then applies. `wait` clears the move at once and stops the member where it stands, even over a pool.
- `settle` puts every member at its destination at once and removes leaving ones, for Quiet mode, reduced motion and first display.

- [ ] **Step 1: Write failing tests** for: every row of the table; tools that overlap (reading while running shows the command); leaving and turning round; a move that finishes across a change; `wait` stopping mid-pool on the next step; 12 agents on a small floor with distinct tiles and foes; three hits then a new foe; no foe species on the team; walkers never on a pool, for 50 seeds and 60 simulated seconds; every member at its goal after `settle`; without wild sprites and without moves (then `trainingAt` timing applies).
- [ ] **Step 2: Run** `npx tsx --test tests/crew.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** without canvas or DOM types.
- [ ] **Step 4: Run** the test. Expected: PASS.
- [ ] **Step 5: Commit** `Simulate the expedition: explore, scout, battle, wait and return`.

### Task 6: The camera

**Files:** Create `src/camera.ts`, `tests/camera.test.ts`.

**Interfaces:**

```ts
export interface Candidate {id:string;needsYou:boolean;lastSeen:number}
export class Director {
 readonly picked:string|undefined
 pick(id:string):void
 auto():void
 choose(team:Candidate[],now:number):string|undefined
}
export function origin(center:Point,world:{width:number;height:number},screen:{width:number;height:number},scale:number):Point
export function glide(from:Point,to:Point,delta:number):Point
export function edgeMarker(p:Point,origin:Point,screen:{width:number;height:number},scale:number,margin:number):Point|undefined
```

- `choose`: a picked agent always wins. When it is no longer on the team, Auto resumes. Auto takes the agent that has needed you longest (lowest `lastSeen`), otherwise the most recent `lastSeen`, and stays on its choice for 4,000 ms unless someone newly needs you.
- `origin` clamps to the world and centres a world smaller than the screen. `glide` covers most of the distance in 300 ms. `edgeMarker` is `undefined` for a point on screen, else the nearest point inside `margin`.

- [ ] **Step 1: Write failing tests** for each rule, including a picked agent that leaves, the 3,999 and 4,000 ms boundary, and a marker for each side and corner.
- [ ] **Step 2: Run** `npx tsx --test tests/camera.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** it. Expected: PASS.
- [ ] **Step 5: Commit** `Choose who the camera follows`.

### Task 7: Draw the dungeon

**Files:** Create `src/webview/dungeon.ts`, `tests/dungeon-browser.mjs`. Modify `src/webview/app.ts`, `scripts/preview.mjs`, `tests/preview-server.mjs`, `package.json` (`"test:dungeon": "node tests/dungeon-browser.mjs"`).

**Interfaces:**
- `paintFloor(floor,tileset,sheet,seed):HTMLCanvasElement` draws the static floor once. `drawLive(ctx,floor,tileset,sheet,time,view)` draws only the animated tiles on screen.
- `startPreview({dungeons=false}={})` removes `dungeons` and `wild` from the pack unless asked, so the present browser, training and widget tests keep testing packs without them.
- `canvas.dataset` gains `place`, `following`, `dungeon` (JSON per member: `id, act, action, move, foe, tile, overPool`), `markers` and `drawMs` (average of the last 120 frames).

Behaviour:

- The view shows the place of the followed agent, or the base when nobody works. The dungeon is drawn at 2 CSS px per pixel; **Zoom in** makes that 3. The heading and the widget show `<dungeon> · Floor 1`.
- In a pack with dungeons, base agents only rest and wander, with no Substitute. An agent that leaves fades out over 400 ms.
- Swimmers over a pool lose their lowest 6 px behind a waterline. Floaters are drawn 6 px above their shadow throughout the dungeon. A faded member has 45% opacity and `…`.
- Off-screen teammates in the same place get an edge marker with their portrait, red when they need you.
- A new `expedition` builds a new floor and crew and calls `settle`. Without one, everyone is at the base.
- A missing tileset image gives a plain floor in the tileset's average colours; a missing foe sheet gives the Substitute.
- The demo runs its own `Expedition`. Credits list the dungeon data and the wild Pokémon's artists. Connections says how to add dungeons when the pack has none, and shows `dungeonsError`.

- [ ] **Step 1: Write failing browser checks:** a prompt moves an agent from `place:'base'` to `'dungeon'`; editing shows a move and a foe that is not on the team; reading and working change tile without a move; approval freezes it with `act:'wait'` by the next frame; a new expedition and a reloaded pack while one agent works and another walks out leave each in the place its status calls for; finishing returns it to the base; a swimmer crosses a pool; aborted tileset and foe images leave the agent drawn and `#empty` hidden; Quiet keeps `tile` and pixels constant; eight agents at 460 × 440 give `drawMs` under 4; without dungeons the Substitute scene is unchanged.
- [ ] **Step 2: Run** `npm run build && npm run test:dungeon`. Expected: FAIL.
- [ ] **Step 3: Implement.** Move only what the dungeon needs out of `app.ts`.
- [ ] **Step 4: Run** the build, then `test:dungeon`, `test:browser`, `test:training` and `test:widget`. Expected: PASS. View the screenshots of a water, a lava and the sky dungeon.
- [ ] **Step 5: Commit** `Show working agents exploring and battling in the dungeon`.

### Task 8: The second screen

**Files:** Create `src/webview/cards.ts`. Modify `src/webview/app.ts`, `src/webview/style.css`. Test `tests/dungeon-browser.mjs`, `tests/widget.mjs`.

**Interfaces:** `renderCards(root:HTMLElement,cards:Card[],actions:{pick(id:string):void;auto():void}):void` with `Card {id,name,portrait?,status,place:'base'|'dungeon',needsYou:boolean,followed:boolean}`.

- Shown in the Explorer and desktop widgets when the pack has dungeons: an **Auto** button, then one button per active agent. Order: those that need you, then the team's stable order. Three columns in the desktop widget, two in the Explorer widget; past six, the cards scroll. Under 300 px high they become one scrolling row of 34 px.
- A card shows portrait, Pokémon name and status; an idle agent's status is `At base`. Its accessible name also has the client's label. Red border and `!` or `?` when it needs you. `aria-pressed` marks the followed one.
- Clicking pans and follows, also to the base. In the full guild, choosing a name in the team list does the same, and **Auto** sits with the scene controls.
- Rendering keeps keyboard focus and scroll position.

- [ ] **Step 1: Write failing checks** at 460 × 440 and 270 × 440: click and follow, switch to base, Auto, attention first and red without moving a picked camera, eight agents scroll, focus survives a snapshot; at 260 × 240 the canvas is at least 120 px high with no page scrollbars; in the full guild a team name pans.
- [ ] **Step 2: Run** `npm run build && npm run test:dungeon && npm run test:widget`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** them again with `test:native`. Expected: PASS. Compare the screenshots with the design's sketch.
- [ ] **Step 5: Commit** `Add the second screen for finding any agent`.

### Task 9: Documentation, measurements and full check

**Files:** Modify `README.md`, `ARCHITECTURE.md`, `docs/SETUP.md`, `docs/ATTRIBUTION.md`, `docs/IMPLEMENTATION.md`.

- [ ] **Step 1: Document** the scenes and that they are decoration ("turn finished", never "task succeeded"), who crosses what, the second screen, `import:scenery` followed by `import:wild`, that Codex mostly shows the command scene, sources and credits.
- [ ] **Step 2: Measure** that every species in the local pack resolves to a movement type, and pack size, manifest size, pack load, first frame and `drawMs` with eight agents, before and after. Stop and report if load and first frame together are more than 200 ms slower.
- [ ] **Step 3: Run everything:** `npm run check`; `test:browser`, `test:training`, `test:widget`, `test:dungeon`, `test:native`, `test:extension`, `test:package`; and `python -m unittest` for all four Python test files. Expected: all exit 0.
- [ ] **Step 4: Confirm** that Git and the VSIX hold no artwork or game data.
- [ ] **Step 5: Commit** `Document the dungeon and second screen`, then open a pull request for the owner.

Upgrading the owner's own pack is not part of this plan. Ask first, rehearse on a copy, and back it up.
