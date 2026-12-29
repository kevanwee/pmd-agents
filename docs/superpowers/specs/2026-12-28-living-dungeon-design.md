# PMD Agents 1.0.0: the living dungeon

Status: approved by the owner on 28 December 2026. All three stages are released in 1.0.0.

Items marked **(call)** were settled while writing this document, and the owner approved them with the document as a whole. Everything else in "Agreed behaviour" was chosen or approved by the owner on 28 December 2026.

## Why

Today every busy agent looks the same: it stands at a station in a Friend Area and hits a Substitute. The view is static, and it hides most of what an agent is doing. The owner wants a more robust world with varied moves, attacks and scenarios that shows more of each agent's real actions.

Success looks like this: with several agents running, a glance tells you who is busy, roughly what each is doing and who needs you. Watching for ten minutes does not feel like a loop.

## Goals

1. Show where work happens: agents rest at the base and enter a dungeon when they start working.
2. Give each kind of observed action its own scene.
3. Use each Pokémon's own animations and the game's own move effects.
4. Find any agent with one click.
5. Make terrain matter: water, lava and open sky can be crossed only by Pokémon suited to them.

## Non-goals

- No playable game: no levels, health, items, score or dungeon editor.
- No sound in the three stages below. The owner has since made it the next goal; see "Next goal: sound effects".
- No new agent providers.
- No change to how sessions are discovered or attached, or to which Pokémon an agent keeps.

## Anti-goals

The release has failed if any of these is true, even if everything runs:

- A scene suggests that work succeeded, or how much is left, when that was not observed.
- An agent that needs you is hard to find.
- An agent is stuck, hidden or lost on the map.
- Movement looks random instead of following what the agent does.
- The widget makes VS Code feel slower.

## Constraints

- Artwork and game data are imported to the user's local pack with source, SHA-256 receipt and credits. None enters Git or the VSIX.
- Sources stay pinned: pmd-red `013475aa04f5be3191e5527c186d9bfceae7cae0`, SpriteCollab `47e5b9920bc5b2b491c53b18076300dc6813f103`, PokeAPI data `c80757193bd0889054e36f4209762360bdaa4b95`.
- Views receive event categories only. Prompts, commands, file names, search terms and tool output never reach them.
- A timer never means completion. Uncertain and unavailable sessions are shown as such.
- Quiet mode and reduced motion keep working.
- Packs from earlier versions keep working.

## Approaches considered

| Approach | Gains | Costs |
| --- | --- | --- |
| **One generated floor shared by the team (chosen)** | One world; teammates meet; the map changes | Wider than the widget, so it needs a camera and a way to find people |
| One small floor per agent | Always in frame | Six separate little worlds; no team |
| Fixed, hand-made rooms | Simplest to build | Becomes static again, which is the original complaint |

The owner chose the shared floor and asked for a second menu, like the lower screen of a 3DS, to solve the finding problem.

## Agreed behaviour

### Base and dungeon

- Agents rest at the chosen Friend Area. The 73 existing maps stay.
- An agent leaves for the dungeon when it starts working and returns by the stairs when its turn finishes.
- A resting agent wanders, sits, eats or sleeps with its own animations. Substitutes are gone from the base.

### Second screen

```text
+--------------------------------+
| Tiny Woods · Floor 3           |
|        dungeon view            |
|                         < Umb! |   edge marker for someone off screen
+--------------------------------+
| [Auto]                         |
| [! Umbreon ] [ Charizard ] [..]|   needs you first
|   Approval     Editing         |
| [ Squirtle ] [ Eevee     ] [..]|
|   Reading      At base         |
+--------------------------------+
```

- It lists every active agent with its Pokémon, name and status.
- Clicking a card pans to that agent and follows it, switching to the base if it is resting there.
- **Auto** lets the camera choose: first anyone who needs you, then whoever acted last.
- The camera never leaves an agent you picked. If someone else needs you, their card and edge marker turn red.
- Agents that need you come first. Past six, the cards scroll.
- Three columns in the desktop widget, two in the Explorer widget. The full guild window keeps its team list, where clicking a name pans too.

### What each action looks like

| Observed | Scene |
| --- | --- |
| New prompt | Leaves the base and enters the floor |
| Thinking, or a tool with no category | Explores from room to room **(call)** |
| Read, search files | Scouts a room and looks around |
| Edit, write | Battles a wild Pokémon with its own moves |
| Command | Charges, then uses a bigger move |
| Web search, web page | Uses a long-range move or gazes up |
| Tool reports an error | Triggers a trap and gets hurt |
| Subagent starts | A partner arrives and follows |
| To-do list updated | Stops and nods over its plan |
| Approval or input needed | Stands still with `!` or `?` |
| Turn finishes | Takes the stairs back to base |
| Turn fails | Faints and wakes at base with `!` **(call)** |
| Turn interrupted | Warps back to base **(call)** |
| Status unconfirmed, observation paused or unavailable | Stays where it was, faded, with `…` **(call)** |

Terminals follow the same table: a running command enters the dungeon, and the terminal returns to base when the command ends **(call)**.

Battles are decoration. A wild Pokémon fainting never means the code works, and the stairs mean "turn finished", never "task succeeded". Help text and the README say so.

A trap means the tool result was marked as an error. That includes a command that exits with an error and a tool call you refused, so the label is "Tool reported an error" **(call)**.

## Floor size and longer tasks

*Changed on 29 December 2026: the owner found these floors too small, so they are now 56 × 36, 76 × 46 and 100 × 58 tiles, larger than the game's. The original reasoning follows.*

A floor never exceeds the game's own maximum of 56 × 32 tiles (1344 × 768 pixels). That is already about six desktop-widget screens wide at 2× zoom, so a larger one would mostly add empty walking. Bigger work gets more floors instead, because nobody can know a task's size when it starts.

- **More agents, larger floor (call).** 1–2 agents: about 28 × 20 tiles. 3–5: about 42 × 26. Six or more: 56 × 32. Partners count. The size is fixed when a floor is created.
- **More work, deeper floors (call).** After 30 finished actions by the team, everyone takes the stairs down together. After five floors the team moves to another dungeon with different scenery and wild Pokémon.
- **The floor number counts work seen, never progress.** It is not shown as a fraction or percentage.
- A waiting agent does not hold the others back. It moves down with the team and keeps its `!`.
- When everyone is back at base the expedition ends. The next prompt starts a new one. Reloading the window also starts a new one **(call)**.

## Terrain

Pools sit between rooms, so they create shortcuts for some Pokémon and detours for others.

### Who can cross what

| Movement | Water | Lava | Open sky | Examples from the game's data |
| --- | --- | --- | --- | --- |
| Walks | No | No | No | Eevee, Bulbasaur, Pidgey |
| Swims | Yes | No | No | Squirtle, Totodile, Dratini |
| Lava-walks | No | Yes | No | Charmander, Charizard, Torchic |
| Floats | Yes | Yes | Yes | Butterfree, Zubat, Gyarados, Latias |

- The game records a movement type for every Generation 1–3 Pokémon. That record always wins, even where it is surprising: Pidgey walks, and Charizard crosses lava but does not float.
- Newer Pokémon have no record, so types and abilities decide **(call)**: Flying or Levitate floats, otherwise Water swims, otherwise Fire lava-walks, otherwise it walks. Rowlet and Yveltal float, Froakie swims, Ceruledge crosses lava, Appletun walks. A form uses its species' record.
- Ghosts that pass through walls in the game float here instead **(call)**. A Pokémon inside a wall is hidden, and finding agents matters more.

### What the pools are

The game's own table labels only a few tilesets. All 56 usable ones were drawn and inspected on 28 December 2026: `b46`, `b48` and `b59` are lava and are labelled so. `b09` and `b35` are labelled water but look like open sky, so they are treated as sky **(call)**. The game lets swimmers cross those two. The remaining 51 look like water and are treated as water.

### Rules that keep everyone moving

- Every room, corridor and staircase connects by ordinary ground. No Pokémon ever needs a pool to get anywhere.
- Each Pokémon takes the shortest route its own movement allows.
- Pokémon cross pools but do not stop there to work. An agent that needs you mid-crossing stops where it is, still visible.
- Swimmers show a waterline, and floaters hover above their shadow **(call)**.

## Moves and wild Pokémon

- A Generation 1–3 Pokémon uses moves from its own learnset in the game data. Up to eight are chosen; edits use up to five ordinary ones and commands the three strongest **(call)**.
- A Pokémon with fewer than eight attacks there, and every newer one, also uses the moves it learns in the main games that Red Rescue Team can draw. The few without any use a short list for their types **(call)**. Fairy has no Red Rescue Team moves and uses Normal ones.
- Each move plays its own effect: at the user, in flight, or on the target. Effects without colours of their own use the game's shared palettes.
- If a sprite lacks an animation, the scene falls back in a fixed order that ends in Attack, Walk or Idle, which every pack has.
- About two wild Pokémon stand in each room before anyone arrives. An agent walks to the nearest free one. Nobody is ever added for a fight: without a free one in reach, the agent looks through the rooms. A replacement arrives at least 14 tiles from every agent.
- Wild Pokémon walk around their rooms and sometimes to another one, and hold still for the agent that comes to fight them. After each hit they survive, they answer with a move they learn. An agent flinches but never faints from it, because fainting means a failed turn.
- Wild Pokémon come from the game's spawn list for the dungeon, limited to about 40 species in total **(call)**. They are scenery: no card, no name, and never a species that a teammate is currently using.

## How it fits together

```mermaid
flowchart LR
  P[Transcripts and hooks] --> E[Event with a wider category and an error flag]
  E --> G[Guild store]
  G --> X[Expedition: dungeon, floor, seed, size]
  G --> S[Snapshot]
  X --> S
  S --> V[Each view: floor, scenes, camera, second screen]
  A[Local artwork pack] --> V
```

- **Events.** `Activity` gains `browsing`, `planning` and `delegating`. A finished tool can carry a `failed` flag. Categories still come from the tool's name alone. Codex mostly reports one general command tool, so its agents mainly show the command scene; that is stated in the README instead of being disguised.
- **Hook versions.** A window still running an older version ignores the new categories until it is reloaded. The release notes say so.
- **Expedition.** The extension host owns the dungeon, floor, seed and size, and sends them in the snapshot. All views draw the same floor. Exact positions can differ between views, as they do today.
- **Floor generator.** Original code that takes a seed and size and returns tiles, rooms, stairs and pools. It has no VS Code or drawing dependency.
- **Terrain, scenes and camera.** Separate modules with no drawing code, so each can be tested in Node. `src/webview/app.ts` keeps drawing and input.
- **Importers.** Dungeon and effect artwork is prepared by the Python scenery importer, which already handles the maps. Extra Pokémon animations are added to both sprite importers, which must continue to measure identical anchors.

### Partners

When hooks report a subagent, that subagent is the partner and has a card. Without hooks, only the call that started it can be seen, so an uncarded partner appears while that call is open **(call)**. The two are never shown for the same subagent.

### Timing

- Labels, cards and markers update at once. Animations never delay them.
- Real actions can arrive faster than scenes. The current move finishes, then the newest action plays; skipped ones are not queued **(call)**. An error is always shown, once.
- In Auto, the camera stays on an agent for at least four seconds unless someone needs you **(call)**.

### When something is missing

- A pack without dungeon artwork keeps today's scenes, including the Substitute, and Connections explains how to add it.
- A tileset, effect or animation that fails to load is skipped for another. The agent is always drawn.
- In Quiet mode and reduced motion, agents appear in the right place, the camera cuts instead of panning, and nothing animates.
- If the widget is very short, the second screen shrinks to one scrolling row.

## Build stages

Each stage is merged to `main` when it passes, and 1.0.0 is released after the third.

1. **Moves and animations.** Importers, real move effects and learnsets, shown in the existing base scenes.
2. **Dungeon, terrain and second screen.** Floors, routes, base-to-dungeon travel, wild Pokémon, camera and cards.
3. **The remaining scenes.** Errors, partners, to-dos, web search, failed and interrupted turns, going deeper.

### Next goal: sound effects

Requested by the owner on 28 December 2026, to start once the work above is running well: sound effects like those in the PMD games. It needs its own design and approval.

Known so far, from the pinned pret/pmd-red revision:

- `sound/` holds the game's songs and effects as sequences with their samples. They would have to be rendered to audio files by the importer.
- The move table gives 105 of 430 moves a sound of their own, from 8 distinct sounds. Where the other moves get theirs still has to be traced.

Already settled: sound starts off (`docs/PLAN.md`), and game audio stays in the local pack with a receipt, like the artwork.

## How it will be checked

| Claim | Check |
| --- | --- |
| Nobody gets stuck | Generate 2,000 seeds at each size; every room and staircase connects by ordinary ground |
| Terrain is respected | For each movement type, no step of any route lands on a forbidden tile |
| Terrain data is right | Every installed species resolves to a movement type; the examples above are tested by name |
| Each action has its scene | Table-driven test from event to scene, including overlapping tools |
| Nothing private leaks | Events with prompts, commands and paths produce snapshots without them |
| The second screen works | Browser tests at 460 × 440 and 270 × 440: click, follow, Auto, attention, more than six agents |
| It stays light | Eight agents at 460 × 440 draw in under 4 ms per frame on average on the owner's computer |
| Old packs still work | The existing widget, training and native tests pass with a pack that has no dungeon data |
| Everything else | `npm run check` and the matching `test:*` scripts |

## What was tested before writing this

Throwaway scripts decoded 56 of 56 random-floor tilesets and 139 of 139 move-effect files, and drew sample floors, a sample battle and the second screen. None of that code is in the repository. The size limits, movement types, spawn lists and learnsets were read from the pinned game data.

Not yet tested: drawing speed, the added pack size, and matching every effect to its shared palette. Stage 1 measures the last two and stage 2 the first.

## Left to the builder

Exact room shapes, pool frequency, move lists for newer types, which dungeons and wild Pokémon are included, card styling within the approved mock-up, and module names.
