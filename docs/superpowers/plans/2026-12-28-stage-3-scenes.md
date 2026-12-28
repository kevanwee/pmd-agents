# Stage 3: The Remaining Scenes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Errors, helpers, plan updates, web searches, failed turns, interrupted turns and long tasks each get their own scene, and very fast actions become visible.

**Architecture:** Events gain three categories and an error flag, still derived only from tool names and result flags. The guild store counts what each agent started, finished and got wrong. The pure `Crew` simulation turns those counts into scenes, `Expedition` turns finished actions into deeper floors, and the webview draws the result.

**Tech Stack:** TypeScript, node:test through tsx, Canvas 2D, Playwright, Python 3 with Pillow.

**Spec:** `docs/superpowers/specs/2026-12-28-living-dungeon-design.md`

## Global Constraints

- Sources stay pinned: pmd-red `013475aa04f5be3191e5527c186d9bfceae7cae0`, SpriteCollab `47e5b9920bc5b2b491c53b18076300dc6813f103`.
- Artwork goes only to the local pack, with source URL, SHA-256 and credit. Nothing from it enters Git or the VSIX, except curated README screenshots.
- Views receive event categories, counts and flags only. Prompts, commands, file names, search terms and tool output never reach them.
- A timer never means completion. The floor number counts work seen and is never shown as a fraction or percentage.
- Labels, cards and markers update at once. Animations never delay them.
- Quiet mode and reduced motion: agents appear in the right place, the camera cuts, nothing animates.
- Packs without dungeons, and stage 2 packs without the trap picture, keep working.
- No comments or docstrings in new or changed lines (`CLAUDE.md`). No Claude attribution in commits or pull requests (`tasks/lessons.md`).
- `npm run check` exits 0 before the stage is finished.
- Work on branch `feat/stage-3-scenes`. Do not publish a release.

## Decisions made while planning

1. **Fast actions linger.** A file read takes milliseconds, so today its scene is over before anyone sees it. Each started tool now keeps its scene for 1.6 seconds after the agent gets into place. A newer tool replaces it at once. The label always shows the truth.
2. **No new hooks.** Errors, failures and interruptions are read from the transcripts the extension already watches. Newer Claude Code versions have hook events for them, but an unknown name could make an older version reject the user's settings.
3. **Two wrong labels get fixed.** A Claude turn stopped by an API error, such as a rate limit, now reads "Failed" instead of "Turn finished". An interrupted Claude turn now reads "Interrupted" instead of looking like a new prompt.
4. **Codex shows more than commands.** Recent Codex logs record completed file changes, web searches and failed commands separately. Those get their own scenes; older logs keep the command scene.
5. **Errors that arrive together share one trap.**
6. **Going deeper is a short black title card**, as in the game, and the team is already in place on the new floor. Walking everyone to the stairs would hide what they are doing for many seconds.

## Not in this stage

Sound, new providers, and reading subagent transcripts. A background subagent without hooks shows a partner only while the call that started it is open.

## Review Focus

1. Twenty quick tool calls in one second: the agent shows the newest one and is never left replaying old ones. (Task 2)
2. A transcript is read for the first time, or again from the start: old errors set off no traps and old actions take nobody deeper. (Tasks 3 and 6)
3. A turn fails or is interrupted while the agent is waiting, crossing a pool or in the middle of a move: it ends its scene where it stands and appears at base. (Task 4)
4. A new prompt arrives while an agent is fainting or warping: it carries on from the same spot, fully visible. (Task 4)
5. The floor changes while you follow a picked agent, one agent waits for approval and another is leaving: the camera stays with your pick, the waiting one keeps its `!`, and nobody is lost. (Task 6)

## Facts checked on 28 December 2026

- Claude marks a failed tool with `is_error: true` on the `tool_result` block. A refused tool call carries it too.
- An interrupted Claude turn ends with a `user` record whose single text block starts with `[Request interrupted by user`. An API error is an `assistant` record with `isApiErrorMessage: true` and `stop_reason: "stop_sequence"`.
- Codex `event_msg` records of type `item_completed` hold `item.type`, `item.id` and, for some, `item.status`: `CommandExecution` and `McpToolCall` (`completed` or `failed`), `FileChange`, `WebSearch`. They arrive while the surrounding `exec` call is still open.
- Tool names seen: `Agent`, `TodoWrite`, `WebFetch`, `WebSearch`, `PowerShell` (today counted as thinking).
- Picture 19 in `trappat.inc` is the spike trap. It uses the same palette as the stairs.
- In the owner's pack of 55, 48 have a move with a projectile, 37 have `Nod` and `LookUp`, 38 have `Faint`, and all have `Hurt` and `Rotate`.

---

### Task 1: Wider events

**Files:** Modify `src/core.ts`, `src/provider.ts`, `src/transcript-decoder.ts`, `src/journal.ts`, `src/webview/app.ts` (label tables). Test `tests/core.test.ts`, `tests/transcripts.test.ts`, `tests/journal.test.ts`.

**Interfaces (produces):**

```ts
export type Activity='idle'|'working'|'reading'|'editing'|'running'|'browsing'|'planning'|'delegating';
interface Event {/* existing */ failed?:true}
interface Agent {/* existing */ latest?:Activity; started:number; finished:number; errors:number; erred:boolean}
```

- Tool names, lower case: `browsing` for `webfetch`, `websearch`, `web_search`, `web_fetch`; `planning` for `todowrite`, `taskcreate`, `taskupdate`, `update_plan`; `delegating` for `task`, `agent`, `spawn_agent`; `powershell` joins `running` and `notebookedit` joins `editing`. `webfetch` and `websearch` leave `reading`.
- With several tools open, the first of `editing, running, browsing, reading, planning, delegating` wins.
- `failed` is valid only on `tool-end`. `normalize` sets it for the event name `PostToolUseFailure`, which the decoders emit; `EVENTS` in `hooks-config.ts` does not change. `normalize` also sets `activity` on a `tool-end` that names its tool.
- Store: an accepted `tool-start` adds 1 to `started` and sets `latest`. A `tool-end` adds 1 to `finished` only if that tool was open; if it was not open but has an `activity`, it adds 1 to `started` and sets `latest`. `failed` adds 1 to `errors` and sets `erred`. Any later `tool-start`, `pulse`, `turn`, `finish`, `failure` or `interrupt` clears `erred`. `resetObservation` sets the three counts to 0.
- Codex items become `tool-end` events named `shell`, `apply_patch`, `websearch` and `mcp`, with `failed` when `status` is `failed`.
- `SubagentStart` becomes kind `turn`, so a child is at work from the start.
- `status()`: `browsing` 'Searching the web', `planning` 'Updating its plan', `delegating` 'Working with a helper'. `erred` while not idle and without attention gives 'Tool reported an error'. The journal uses 'Web search started', 'Plan updated', 'Helper started' and 'Tool reported an error'.

- [ ] **Step 1: Write failing tests:** a table from each tool name to its category; the priority order with all six open; the counts for start/end, a duplicate end, an end that was never opened with and without `activity`; `erred` set by a failed end and cleared by the next `pulse`; `failed` rejected on `tool-start`; a Claude failed result, refused call, interruption and API error give `errors`, `errors`, 'Interrupted' and 'Failed'; ordinary user text that merely contains `[Request interrupted by user` later in the message is a new turn; Codex `CommandExecution` failed, `FileChange` and `WebSearch` items inside an open `exec` give `errors:1`, then `latest` `editing` and `browsing`, with `finished` 1 after `exec` closes; no record's text, query, command or path appears in any event.
- [ ] **Step 2: Run** `npx tsx --test tests/core.test.ts tests/transcripts.test.ts tests/journal.test.ts`. Expected: FAIL on the new cases.
- [ ] **Step 3: Implement.** Update every `Record<Activity,…>` the type checker reports. In a pack without dungeons, the three new activities train like `working`.
- [ ] **Step 4: Run** the tests and `npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `Recognise errors, web searches, plans, helpers and interruptions`.

### Task 2: Scenes that linger, web and plan scenes

**Files:** Modify `src/crew.ts`, `src/moves.ts`, `src/webview/app.ts`. Test `tests/crew.test.ts`, `tests/moves.test.ts`, `tests/dungeon-browser.mjs`.

**Interfaces:**
- Consumes `Agent.latest`, `Agent.started` from Task 1.
- `MoveSet` gains `ranged?:Move`: the strongest candidate with a `projectile`.
- `Act` gains `'browse'|'plan'`. `delegating` uses `explore`.
- `export interface Seen {started:number;errors:number}`. `Crew`'s constructor takes a last parameter `seen:Map<string,Seen>=new Map()`, owned by the view so it outlives a floor. `sync` updates it for every teammate, including those at base, and removes ids that left. An id seen for the first time only records its counts.
- `Member` gains `foeDistance:number`: `FOE_DISTANCE` in battle, `FAR=77` when browsing. `app.ts` uses it for the foe's position.
- `export const LINGER=1600`.

Rules: when `started` rises, `latest` becomes the lingering scene and replaces any earlier one. Its time runs only while the agent is not walking. An open tool's own scene wins over a lingering one; waiting and leaving win over both.

`browse`: with `moves.ranged` and a free place that has three more ground tiles to its right, the agent attacks a wild Pokémon at `FAR` with that move, and claims all four tiles. Otherwise it stays where it is and plays `LookUp`, or `Idle`. `plan`: it stays where it is, faces the viewer and plays `Nod`, or `Idle`.

- [ ] **Step 1: Write failing tests:** the scene table for the three activities; a read that started and ended between two syncs still shows one room scouted for at least 1.6 s, then exploring; twenty started tools ending with an edit show only the battle; a tool that opens during a lingering scene replaces it; approval stops a lingering scene at once; browsing uses only the ranged move, with the foe 77 px away and four ground tiles; without a ranged move it plays `LookUp`; planning plays `Nod` and does not move; a first sync with `started:50` lingers on nothing; the waiting-agent and room-to-stand tests from stage 2 still pass with browsing agents in the mix.
- [ ] **Step 2: Run** `npx tsx --test tests/crew.test.ts tests/moves.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** in `crew.ts` and `moves.ts`, then draw with `member.foeDistance`.
- [ ] **Step 4: Add** the browser scenario `web searches and plans have their own scenes`: `dataset.dungeon` shows a move with a foe for a browsing Charmander and action `Nod` for a planning Eevee.
- [ ] **Step 5: Run** the unit tests and `npm run test:dungeon`. Expected: PASS.
- [ ] **Step 6: Commit** `Show quick actions, web searches and plan updates`.

### Task 3: Traps

**Files:** Modify `scripts/rescue_dungeons.py`, `src/dungeons.ts`, `src/assets.ts`, `src/crew.ts`, `src/webview/app.ts`, `tests/fixtures.ts`. Test `scripts/test_rescue_dungeons.py`, `tests/dungeons.test.ts`, `tests/crew.test.ts`, `tests/dungeon-browser.mjs`.

**Interfaces:**
- `stairs(text)` becomes `picture(text,number)`; `STAIRS_DOWN=22`, `SPIKES=19`. The export writes `dungeons/trap.png` and `"trap":"dungeons/trap.png"`.
- `DungeonData` gains `trap?:string`, valid only as that exact path. A missing trap file sets no error; the trap is then not drawn.
- `Member` gains `trap:boolean`. `export const TRAP_TIME=1200`.

Rules: a rise in `errors` leaves one pending trap. It plays after the current move, at the next tile centre, for `TRAP_TIME`: the agent plays `Hurt`, `trap` is true unless it is over a pool, and the picture is drawn under it with the existing hit particles. A pending trap waits while the agent waits for you, and plays before the agent leaves. `settle()` drops it.

- [ ] **Step 1: Write failing tests:** the Python picture test for both numbers; data with, without and with a wrong trap path; one error gives exactly one trap of 1.2 s and exploring continues; three errors in one sync give one trap; an error in the middle of a move waits for the move; an error followed at once by the turn's end shows the trap, then the stairs; an error during approval shows after it is answered; a first sync with `errors:9` and a later drop to `errors:2` show none; Quiet shows none.
- [ ] **Step 2: Run** the four test files. Expected: FAIL.
- [ ] **Step 3: Implement**, then run `npm run import:scenery` on `assets/local`.
- [ ] **Step 4: Add** the browser scenario `an error sets off a trap`: the card says 'Tool reported an error' at once, `dataset.dungeon` shows `trap:true` with action `Hurt`, and a run with `trap.png` blocked still shows `Hurt` and no error page.
- [ ] **Step 5: Run** the tests. Expected: PASS. Look at the screenshot.
- [ ] **Step 6: Commit** `Set off a trap when a tool reports an error`.

### Task 4: Failed and interrupted turns

**Files:** Modify `src/crew.ts`, `src/webview/app.ts`. Test `tests/crew.test.ts`, `tests/dungeon-browser.mjs`.

**Interfaces:** `Member` gains `opacity:number` (1 normally) and `lift:number` (0 normally). `export const WARP_TIME=700`. `app.ts` has `WAKE_TIME=1500`.

Rules: `agent.outcome` decides how a leaving agent goes. `finished` takes the stairs. `failed` plays `Faint` where it stands, or `Hurt`, for `faintLength(species)` and fades over the last 300 ms. `interrupted` plays `Rotate`, rises 40 px and fades over `WARP_TIME`. After a faint, the agent appears at base playing `Sleep` for `WAKE_TIME`, then stands with `!`. Going back to work resets `opacity` and `lift` and keeps the position.

- [ ] **Step 1: Write failing tests:** both endings from exploring, from a battle, from waiting and over a pool never move the agent and end with it gone; opacity falls to 0 and never rises; a species without `Faint` still disappears; a new prompt halfway through either continues from the same position with opacity 1; a finished turn still walks out; `settle()` removes at once.
- [ ] **Step 2: Run** `npx tsx --test tests/crew.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the simulation, then the drawing and the waking at base.
- [ ] **Step 4: Add** the browser scenario `failed and interrupted turns end differently`, which checks the actions seen and that the failed agent is at base with a red card.
- [ ] **Step 5: Run** the tests. Expected: PASS.
- [ ] **Step 6: Commit** `Faint when a turn fails and warp home when it is interrupted`.

### Task 5: Partners

**Files:** Modify `src/core.ts`, `src/crew.ts`, `src/expedition.ts`, `src/extension.ts`, `src/webview/app.ts`. Test `tests/core.test.ts`, `tests/crew.test.ts`, `tests/expedition.test.ts`, `tests/dungeon-browser.mjs`.

**Interfaces:**
- `export function helpersOf(agent:Agent,team:Agent[]):number` in `core.ts`: open `delegating` tools minus attached, living children, between 0 and 3.
- `Teammate` gains `helpers:number`. `Member` gains `partnerOf?:string` and `species:Species`. A helper's id is `<parent id>>1`, `>2` or `>3`.
- `Expedition.update` counts each agent's helpers towards the floor size, through `team:(Worker&{helpers?:number})[]`.

Rules: a helper is a wild Pokémon that nobody in the team or among the other helpers uses. It arrives by the stairs and follows its parent. A child agent with a card follows its parent too whenever it would explore; its own tools show their normal scenes. Following means heading for a free place within two tiles of the parent and choosing again when the parent is more than three tiles away. When its call closes, or the parent leaves, a helper takes the stairs. Helpers have no card, name, bubble or edge marker, and wild opponents never share their species. A pack without wild Pokémon shows no helpers.

- [ ] **Step 1: Write failing tests:** `helpersOf` for none, two open, one open with one child, and five open; a helper follows within three tiles through 40 s of exploring; it leaves when the call closes and when the parent finishes; a child agent follows its parent and battles when it edits; a child whose parent is not in the dungeon explores alone; adding a child removes the helper for the same call; no opponent shares a helper's species; two agents with two helpers each get a medium floor.
- [ ] **Step 2: Run** the three unit test files. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Add** the browser scenario `a helper follows without a card`: two members in `dataset.dungeon`, one card, and no edge marker for the helper.
- [ ] **Step 5: Run** the tests. Expected: PASS.
- [ ] **Step 6: Commit** `Bring a partner when an agent starts a helper`.

### Task 6: Going deeper

**Files:** Modify `src/expedition.ts`, `src/webview/app.ts`. Test `tests/expedition.test.ts`, `tests/dungeon-browser.mjs`, `tests/extension.ts`.

**Interfaces:** `Expedition.update` takes agents with `id` and `finished`. `export const ACTIONS_PER_FLOOR=30,FLOORS=5`. `ExpeditionState` does not change shape. `app.ts` has `TITLE_TIME=900,TITLE_FADE=300`.

Rules: each update adds how much each agent's `finished` rose since the last update. An id seen for the first time, or a lower count, only records the new value. At 30 the floor number rises, with a new seed and a size for the current team, and the count returns to 0. After floor 5 a new expedition starts in another dungeon at floor 1. In the view, a new floor while the camera is in the dungeon covers the canvas in black with the dungeon's name and `Floor n` for `TITLE_TIME`, then fades for `TITLE_FADE`. Quiet and reduced motion cut without it.

- [ ] **Step 1: Write failing tests:** 29 finished actions across two agents keep the floor and the 30th changes the seed and number but not the dungeon; the sixth floor is floor 1 of another dungeon; a new agent arriving with `finished:500`, and one whose count drops to 0 and climbs back to 500 in one update, change nothing; the size follows the team at that moment; the count starts again with a new expedition.
- [ ] **Step 2: Run** `npx tsx --test tests/expedition.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Add** the browser scenario `going deeper keeps everyone`: with one picked agent, one waiting and one leaving, a new floor keeps `following`, keeps the waiting one's act `wait`, shows the title, and Quiet shows no title. Extend `tests/extension.ts` to check that a finished tool raises `finished` in the snapshot.
- [ ] **Step 5: Run** the tests. Expected: PASS.
- [ ] **Step 6: Commit** `Go deeper as the team finishes actions`.

### Task 7: Documentation, screenshots and full check

**Files:** Modify `README.md`, `ARCHITECTURE.md`, `docs/SETUP.md`, `docs/ATTRIBUTION.md`, `docs/IMPLEMENTATION.md`, the spec's status line, `scripts/screenshots.mjs`, `docs/screenshots/*`.

- [ ] **Step 1: Document** every scene in the README table; that a trap means "a tool reported an error", including a command that exits with one and a call you refused; that the floor number counts work seen and is not progress; the background-subagent limit; and that a window running an older version ignores new categories until it is reloaded. Correct the note that Codex mostly shows the command scene.
- [ ] **Step 2: Retake** the README screenshots with dungeons, using simulated sessions only.
- [ ] **Step 3: Measure** `drawMs` with eight agents and three helpers. Expected: under 4 ms.
- [ ] **Step 4: Run everything:** `npm run check`; `test:browser`, `test:training`, `test:widget`, `test:dungeon`, `test:native`, `test:extension`, `test:package`; `python -m unittest` for all four Python test files. Expected: all exit 0.
- [ ] **Step 5: Confirm** that Git holds no new artwork besides the screenshots, and the VSIX none.
- [ ] **Step 6: Commit** `Document the remaining scenes`, then open a pull request for the owner.

Merging, refreshing the owner's pack (one new trap picture), installing the build and releasing 1.0.0 are not part of this plan. Ask first.
