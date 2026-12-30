# Architecture

PMD Agents is a VS Code extension that shows local coding-agent sessions (Codex, Claude Code and
terminal jobs) as Pokémon in a Mystery Dungeon guild. Everything runs on your machine: the
extension host observes sessions, reduces them to a small, privacy-filtered state, and
webviews draw the guild from a local artwork pack that is never bundled or uploaded.

For setup and use, see [README.md](README.md). Dated evidence and gaps are in
[docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md), and product decisions in [docs/PLAN.md](docs/PLAN.md).

## Overview

```mermaid
flowchart LR
    subgraph sources["Observation sources"]
        hooks["Codex / Claude hooks<br/><i>hook.ts script</i>"]
        transcripts["Local transcripts<br/><i>transcripts.ts, discovery.ts</i>"]
        terminal["VS Code terminal events"]
    end
    subgraph host["Extension host (Node)"]
        receiver["receiver.ts<br/><i>authenticated local receiver</i>"]
        provider["provider.ts<br/><i>normalize to Event</i>"]
        sessions["sessions.ts · core.ts<br/><i>sessions, state reducer</i>"]
        auto["autoconnect.ts<br/><i>workspace lease</i>"]
        journal["journal.ts<br/><i>bounded activity journal</i>"]
        ext["extension.ts<br/><i>views, commands, settings</i>"]
    end
    subgraph views["Views"]
        panel["Guild panel webview"]
        widget["Explorer widget"]
        desktop["Desktop widget<br/><i>native PmdWidget.cs</i>"]
    end
    pack[("Local artwork pack<br/><i>pmdAgents.assetPath or<br/>~/.pmd-agents/assets</i>")]

    hooks --> receiver --> provider
    transcripts --> provider
    terminal --> sessions
    provider --> sessions
    auto --> sessions
    sessions --> journal
    sessions & journal --> ext
    ext --> panel & widget & desktop
    pack --> panel & widget & desktop
```

## Extension host (`src/`)

| Module | Responsibility |
| --- | --- |
| `extension.ts` | Activation, the guild panel, Explorer widget and desktop companion, commands and settings |
| `receiver.ts`, `hook.ts`, `setup.ts`, `hooks-config.ts` | One receiver per window on a random loopback port with a random bearer token, registered in `~/.pmd-agents/instances`; starting a window clears registrations and leases left by dead ones (`abandoned.ts`); the hook script posts events to it; guided hook installation into Codex and Claude settings |
| `transcripts.ts`, `discovery.ts`, `connectionStatus.ts` | Versioned readers of local transcript structure, Codex directory discovery, and honest explanations of what could not be observed |
| `provider.ts`, `core.ts`, `sessions.ts` | Normalising provider records into events; the session model, attention and ordering rules |
| `autoconnect.ts` | Workspace-scoped automatic attachment with a lease, paused when windows overlap that do not share a guild |
| `shared.ts`, `link.ts`, `messages.ts` | One guild for several windows: who hosts, the connection with its secret and limits, and the checks on every message |
| `host.ts`, `roll.ts`, `guildMemory.ts`, `places.ts` | The guild that the hosting window runs: the merged agents of all windows, the remembered Pokémon, and the workspace each agent shows |
| `teamFile.ts` | The temporary file that tells other local programs which agent is which Pokémon |
| `journal.ts` | A bounded activity journal of tool and status lines, with no raw chat text |
| `favorites.ts` | Spawning: an agent keeps its Pokémon for good; a new one gets the first favorite no known agent has, then a random unused species; forms of one species count as the same Pokémon; favorites come from the `pmdAgents.favorites` setting |
| `expedition.ts` | One expedition per guild: dungeon, floor, seed and size. It starts with the first working agent, goes a floor deeper after every 30 finished actions, changes dungeon after five floors, and ends 20 seconds after the last one goes idle, so a quick follow-up prompt meets the team on its way out |
| `storage.ts` | Atomic writes and file locks for state shared between windows |
| `desktop.ts`, `native/PmdWidget.cs` | The Windows desktop companion window |

**Privacy.** The host hashes provider identities and discards prompts, tool arguments, outputs
and full paths before anything reaches a view. Hooks take priority over transcript replay;
time alone never marks work as complete.

**Window membership.** A verified window token puts a session in this window's guild. In auto
mode, a single eligible workspace window can claim it. Anything else stays an unassigned
candidate until you attach it. Directory equality is never treated as proof of window ownership.

**Shared guild.** Opening a named pipe decides which window hosts, because Windows gives a name to
one process only. The pipe tells the others a port on the loopback address, and the guild itself runs
over that. Each window still observes its own agents and reports them; the host merges them, runs
the dungeon and sends every window the team, and moving pictures while its guild can be seen. When
the host closes, the next window continues from its last picture. The pipe's name depends on the
secret, the extension's version and the artwork folder, so windows that cannot share never meet.

## Guild view (`src/webview/`)

| Module | Responsibility |
| --- | --- |
| `app.ts` | The canvas world at the base and in the dungeon, journal and controls |
| `dungeon.ts` | Painting a floor from its tileset, animated tiles, and edge markers |
| `cards.ts` | The second screen: one card per agent, updated in place |
| `floor.ts` | A floor from a seed and size: rooms, corridors, pools, battle sites, the game's tile masks and shortest routes |
| `dungeons.ts` | Validates dungeon data and decides which Pokémon cross water, lava and sky |
| `crew.ts` | What each agent in the dungeon does: explore, scout, battle, search far away, plan, step on a trap, wait, and return by the stairs, by fainting or by warping. Also the partners that follow an agent. No drawing code |
| `camera.ts` | Who the camera follows, where it looks and who is off screen |
| `navigation.ts` | Floor zones, an 8 px navigation grid with checked edges, routes and six reachable work stations per map. Terrain is built on first use |
| `placement.ts` | Stable roster order and arrivals |
| `moves.ts` | Validates move data and chooses a Pokémon's ordinary and strongest moves from its learnset, or by type |
| `battle.ts` | What a move looks like at a given moment: charge, body animation, effects, impact |
| `rest.ts` | Which pose a resting Pokémon holds, and when it sleeps |
| `training.ts` | Attack sheets with their own timing and hit frames, for packs without move data |
| `pc.ts` | The Pokémon storage system: boxes, forms, choices and the ordered Favorites list |

Animation is independent of session status. Quiet mode, reduced motion and hidden views stop
both scenery and Pokémon motion.

## Artwork pack

The pack is a local folder (the `pmdAgents.assetPath` setting, else `~/.pmd-agents/assets`) with a `manifest.json`, validated by `assets.ts` (geometry, anchors,
timing, at most 128 maps) before anything is drawn. It is never part of Git or the VSIX.

```mermaid
flowchart LR
    sc["PMD SpriteCollab<br/><i>pinned revision</i>"]
    red["pret/pmd-red<br/><i>map, move, effect and dungeon data</i>"]
    sky["pret/pmd-sky<br/><i>map data</i>"]
    poke["PokeAPI sprites,<br/>Smogon icons"]
    imp["import-assets.py ·<br/>importer.ts"]
    scen["import_scenery.py<br/><i>rescue_scenery.py, rescue_maps.py,<br/>sky_scenery.py, rescue_moves.py,<br/>rescue_dungeons.py</i>"]
    dex["catalog.ts · dex.ts ·<br/>gamedata.ts"]
    pack[("Local pack<br/>manifest.json, sheets,<br/>maps, moves, dungeons, receipts")]
    sc --> imp --> pack
    red --> scen
    sky -.->|"with skytemple-files"| scen
    scen --> pack
    poke --> dex --> pack
```

- **Sprites** come from SpriteCollab at a pinned revision, with credits and SHA-256 receipts.
  The Python and TypeScript importers measure identical anchors.
- **Friend Areas** are decoded from the pret decompilations: 57 Red Rescue Team maps always, and
  16 Explorers of Sky maps when skytemple-files is installed. Each map has native palette and
  tile animation and a source receipt. Floors are authored for the original eleven maps and taken
  from the native collision layer for the rest. Area data is in `assets/friend-areas.json`.
- **Moves** are decoded from pret/pmd-red into effect strips and `moves/moves.json`, which holds
  effects, moves, learnsets and type lists. The host validates it when it loads the pack. A damaged
  file turns moves off, is reported under Connections and leaves the rest of the guild working.
- **Dungeons** are decoded from pret/pmd-red into ten tileset sheets and `dungeons/dungeons.json`,
  which holds tile lookups, movement types and spawn lists, plus the stairs and the trap. `import-wild.ts` adds the wild Pokémon
  to the manifest's `wild` list, apart from the roster. Damaged data turns dungeons off and is
  reported under Connections. Which dungeons are included is set in `assets/dungeons.json`.
- **The living Pokédex** (storage system) reads SpriteCollab's tracker, PokeAPI fronts and types,
  and Smogon box icons, all pinned and fetched only as you browse.

## Tests

| Command | Covers |
| --- | --- |
| `npm run typecheck`, `npm test` | Event ordering, attention, membership, recovery, journal, placement, parsing, PNG and AnimData decoding, the Pokédex, navigation on every map |
| `python -m unittest test_rescue_scenery test_rescue_moves test_rescue_dungeons test_import_scenery` in `scripts/` | Map, move and dungeon decoder fixtures, and map preservation when scenery is refreshed |
| `npm run test:browser`, `test:training`, `test:widget` | The guild against a local pack: motion, every map's animated scenery, Quiet, storage, moves with and without move data, idle poses, compact layouts |
| `npm run test:dungeon` | The dungeon and second screen: every scene, swimming, missing artwork, Quiet, new floors, finding agents, frame time |
| `npm run test:extension`, `test:package` | A real VS Code instance in an isolated profile, from source and from the packaged VSIX |
| `npm run test:shared` | Two real VS Code windows that share one guild |

Pack-dependent tests are skipped in source-only CI.

## C4: transcript components and classes (16 October 2026)

```mermaid
C4Component
  title Extension host - transcript ingestion
  Container_Boundary(host, "Extension host") {
    Component(tail, "JsonlTail", "TypeScript class", "Bounded JSONL reads and replacement detection")
    Component(parser, "TranscriptParser", "TypeScript class", "Validates timestamps and builds stable privacy-filtered events")
    Component(decoder, "TranscriptDecoder", "Abstract TypeScript class", "Provider-specific records to allowlisted hook metadata")
    Component(codex, "CodexTranscriptDecoder", "Runtime-neutral TypeScript", "Codex turn, pulse and tool semantics")
    Component(claude, "ClaudeTranscriptDecoder", "Runtime-neutral TypeScript", "Claude message, parallel-tool and turn-boundary semantics")
    Component(normalizer, "normalize", "Node module", "Hashes identifiers and strips raw content")
    Component(sessions, "Sessions / GuildStore", "TypeScript classes", "Membership, ordering and truthful session state")
  }
  Rel(tail, parser, "Supplies records and stable offsets")
  Rel(parser, decoder, "Delegates record interpretation")
  Rel(codex, decoder, "Implements")
  Rel(claude, decoder, "Implements")
  Rel(parser, normalizer, "Builds events from decoded hooks")
  Rel(parser, sessions, "Supplies events through watcher")
```

```mermaid
classDiagram
  class TranscriptDecoder {
    <<abstract>>
    #turn
    +currentTurn
    +decode(record, sessionId, emit)*
  }
  class CodexTranscriptDecoder {
    +decode(record, sessionId, emit)
  }
  class ClaudeTranscriptDecoder {
    +decode(record, sessionId, emit)
  }
  class TranscriptParser {
    -decoder
    +parse(record, offset)
  }
  TranscriptDecoder <|-- CodexTranscriptDecoder
  TranscriptDecoder <|-- ClaudeTranscriptDecoder
  TranscriptParser *-- TranscriptDecoder
```

The parser selects a strategy once per transcript; version gating remains in `metadata()`. Decoders preserve turn state without reading files, accessing a clock, hashing identifiers or using a DOM. They can run unchanged in Node or a browser bundle (runtime isomorphism). The production watcher remains local to the extension host; this does not add browser observation or a provider API. See [the code review](docs/CODE-QUALITY-REVIEW-2026-10-16.md).
