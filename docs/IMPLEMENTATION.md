# Guild implementation — updated 10 October 2026

The owner authorized building after the planning pass. This branch delivers a first usable slice, not the entire roadmap.

## 0.4.2: review and reliability corrections

Reviewed 10 October 2026 after PRs #1 and #2 had already merged. See [the findings, remaining risks and PC portability plan](REVIEW-2026-10-10.md).

Attention keeps the native Idle loop while walking and training stop; quiet/reduced motion remain still. Catalog errors wait for an explicit retry. Imports retain the target teammate chosen at the start. Automatic attachment requires a successful workspace lease. Shared asset writes use unique atomic temporary files and cross-process manifest/receipt locks; download streams and PNG inflation are bounded. Package scripts and lockfile now match the documented 0.4.2 build.

Validation: 61 focused tests, typecheck/build, Playwright and isolated real VS Code integration. New coverage includes concurrent processes, cached asset races, failed catalogs, teammate changes during import, attention Idle frames, streamed size limits, PNG bounds and lease-loss recovery. Native live Claude coverage and large-pack/crash recovery remain explicit next work.

## 0.4.1: spawn by default and team dressing

Delivered 10 October 2026. The owner asked for Pokémon to spawn by default and for the Guild team panel to take the left column so the box stays browsable while dressing the team.

`Sessions.autoAttach` attaches every discovered live session (connection observing, not ended, not excluded) with membership `auto`, after workspace auto-connect has claimed its workspace-scoped sessions. The host passes `false` while the workspace lease reports overlapping guild windows; 0.4.2 also pauses on unavailable leases. Turning the `pmdAgents.autoAttach` setting off releases only `auto` members. The Connections tab shows the toggle with its disclosure, the header badge reads Auto-attach, and the portrait card labels such sessions Auto-attached. One unit test covers spawning, exclusions, release and sources that are not observing.

In the storage system, Guild team now replaces the summary panel; selecting a teammate highlights its row, and choosing from the box while the panel is open assigns without closing, with a note of who now has what. Escape closes the menu, then the panel, then the storage. Browser checks cover the panel in the left column, the box staying available, a choice keeping the storage open and the row updating.

## 0.4.0: the Pokémon storage system

Delivered 10 October 2026. The owner asked for a PC like the main-series games: a living Pokédex in National Dex order where a Pokémon opens a menu for choosing it, its forms, or more detail.

`src/dex.ts` reduces SpriteCollab's `tracker.json` (pinned revision `47e5b99`) to a catalog: 1,025 canon species, 4,021 drawn forms, 3,224 marked ready. Forms are the tracker's own subgroups (shiny, female, alternate), labelled from their names; container nodes are skipped; species whose names collapse to one slug carry their number. *Ready* means the tracker records the sprite set as existing (phase 1 or 2). The tracker's per-file flags were checked against upstream and found unrecorded for every recolour and many older uploads, so the phase decides; the importer still verifies every sheet. A sample of ten unflagged phase-1/2 forms all had the four required sheets upstream; four phase-0 samples had none except one, which the catalog therefore under-reports rather than over-promises.

`src/png.ts` decodes PNGs without native dependencies (colour types 0, 2, 3, 4, 6; bit depths 1–16; no interlace). `src/animdata.ts` parses AnimData.xml with CopyOf alias resolution and cycle detection. `src/importer.ts` fetches one form's AnimData, credits, Idle/Walk/Attack/Sleep (and Shoot) sheets, shadow and offset sheets and portrait at the pinned revision, measures anchors and head offsets exactly as the Python importer does, writes receipts and appends the species to the manifest atomically after `validateSpecies` passes. `tests/png.test.ts` proves equivalence: for every local sheet with shadow and offset sources, the TypeScript measurement equals Pillow's stored anchors and head offsets. `src/catalog.ts` builds and caches `dex.json`. The pack validator now reads only PNG headers, so large packs stay cheap to validate; its caps are 1,200 species and a 16 MB manifest.

The owner then asked for the main-series PC layout as the primary view (their reference was the Generation IV box screen: the box of icons on the right, the selected Pokémon's front sprite and types on the left, a bar of actions below) and for every main-series sprite to be imported. `src/gamedata.ts` fetches box icons (Generation VIII style, which the source has through #898; later species show a scaled front sprite), front sprites and shiny fronts from the PokeAPI sprites repository at revision `35fdbe9`, and types from PokeAPI's CSV data at `c807571`, both into `game/` with receipts. A full local run fetched all 2,948 files with none missing. Icons draw at 2x, the DS proportion; measured content bounds show five of 898 icons wider than the slot, which lose a few edge pixels rather than being scaled unevenly. Move colours now cover all eighteen types, and imported species take their primary type from the pack or PokeAPI. The wallpaper, frames, type badges and menus are original CSS.

`src/webview/pc.ts` is the storage view with two layouts sharing one cursor: the game view (primary) and the guild view (SpriteCollab portraits, the menu beside the box), switched with a header button whose choice is remembered in webview state. Both have thirty slots per box, box navigation, search by name or number, arrow/PageUp/PageDown/Home/End keys, a PMD-style menu (Choose / Forms / Summary / Back) with Escape stepping back one level, and focus preserved across asynchronous portrait, sprite and import arrivals. The game view adds a Guild team panel that selects which teammate is being dressed, a shiny front preview while pointing at a shiny form, and a Fetch all game sprites action with host progress. Box portraits are fetched on demand through the host (`dexPortraits`, at most forty per request, four concurrent, cached with receipts in `dex/portraits.json`); choosing an unimported ready form sends `dexImport`, which the host serialises. Forms without a portrait borrow the nearest drawn one and say so. Imported Pokémon default to the neutral move colour unless the pack already records that species' type.

Validation: 54 focused tests (13 new: decoder filters and palettes, AnimData aliases, catalog forms/ids/boxes/search, in-memory import equivalence with the Python manifest, atomic manifest writes and portrait caching, game asset naming, type CSV parsing and cached file fetching). Browser checks open the storage system in demo, inject catalog, type and sprite fixtures, verify the game view requests the whole box once and stands in with PMD portraits, shows type badges and icons, selects a teammate through Guild team, switches to the guild view and verifies its portrait request excludes pack species, navigates by keyboard, opens Summary and Forms, chooses a shiny that is not yet imported, observes the import request and the resulting assignment, remembers the view, searches, changes boxes, pops the menu over the box, drives the fetch-all progress states and fits a 320 px panel. A real network run in a temporary pack built the catalog in under three seconds, imported Pikachu (Shiny), Arceus (Dragon) and Mr Mime (Altcolor) in about six seconds each with resolved contributor names, loaded the pack and fetched thirty box portraits in under three seconds with the cache serving the second pass. Live VS Code validation of the storage messages was not repeated beyond the existing extension test.

## 0.3.0: traversable maps, animated scenery and workspace auto-connect

Delivered 10 October 2026. The owner reported cramped movement and requested animated map alternatives, automatic connection and public visibility. The source repository is now public; original code licensing and separate local artwork handling are unchanged.

`src/navigation.ts` authors ground and obstacle polygons for Thunder Meadow and Transform Forest. The meadow replaces the oversized tree rectangle with a tighter silhouette and opens the lower clearing. An eight-pixel graph with sampled clearance on every edge finds routes around obstacles without diagonal corner cuts, then simplifies valid straight segments. Readers roam across the clearing; active workers alternate roughly 15 seconds of training with exploration, returning to their reserved station along a valid route. Slots remain stable within each map; map switches intentionally reposition actors at that map’s stations. Destination selection avoids nearby actors; full crowd collision avoidance is not implemented.

Transform Forest imports the existing 32-frame stone sheet with provenance from Toastypk and the Pamtre Berry mirror. It is a real animated layer over the map; JPEG mirror artefacts and chosen 120ms timing are disclosed. Thunder Meadow has original subtle breeze lines, not a fabricated claim of native weather-frame recovery. Both maps fit the canvas, with optional zoom/drag and an authored-walkable-area overlay. Quiet/reduced motion/hidden state stop simulation. Map choice persists in workspace state.

`src/autoconnect.ts` adds explicitly labelled workspace auto mode (default on). Supported recent workspace transcripts automatically become guild members and reconnect after reload. This is intentionally broader than proven native-window ownership: a folder match is eligibility within the chosen workspace scope, not proof of which chat window owns the session. Hash-only workspace leases refresh every four seconds, expire after 30 seconds and check process liveness. Overlapping root/child workspaces suspend automatic attachment at reconciliation; explicit manual and verified-window membership remain. Membership may take up to one heartbeat to reconcile after another window opens. Removed-session exclusions persist (bounded to 128); source events are never persisted. Unscoped hooks remain candidates. Transcript-derived workspace metadata can enable connection while stronger hook activity remains authoritative.

The Activity tab now has a provider/session picker and explains terminal-only events. New chats take the default selection unless the user has selected a teammate. The user clarified that Codex observation was already working; no speculative parser/API change was made. A fresh local probe observed two newly written Codex events with zero read errors.

Validation: 41 focused tests; actual browser pixel changes for the forest layer, greater-than-50-pixel patrol displacement, both maps, zoom/drag, reduced motion, Quiet, narrow layout and existing training/journal checks. An isolated real VS Code host automatically attached a synthetic supported transcript without Scan/Add and passed the existing terminal/webview checks. Two simultaneous lease records test same-folder and parent/child ambiguity; two interactive native-chat windows remain a manual coverage gap. Five labelled demo screenshots were refreshed. Assets remain outside Git and the VSIX.

## 0.2.0: Substitute training, Kanto roster and guided hook installation

Delivered 10 October 2026. Working, editing and shell-running states now train against the authentic Substitute sprite (`sprite/0000/0001`). Reading patrols and returns to its reserved station before attacking. Native Attack/Shoot timing alternates, with head-offset projectile origins, original element-coloured particles and Substitute Hurt frames. Attention, stale observation, Quiet, reduced motion and hidden panels stop training. Cycles are cosmetic, not tool counts, damage or completion signals. Older packs retain a procedural dummy fallback.

The local import now includes all nine Bulbasaur/Charmander/Squirtle line stages plus Eevee, Riolu and Ceruledge. `assets/roster.json` drives staged expansion. The importer preserves original PNGs, sprite/portrait credits, native timing, head/shadow offsets and 238 source receipts. The manifest is replaced only after a complete import. Runtime validation covers the optional Shoot and dummy sheets; existing default character assignments stay stable when the roster grows. Credits identify every imported contributor, including two unresolved upstream Discord credit IDs.

Connections now offers Connect Codex / Connect Claude, an in-panel settings destination and observer-only preview, and an explicit Install hooks button. It no longer opens an unexplained untitled JSON editor. The installer preserves other settings, writes an exact backup before changing configuration, refuses stale previews and repairs a missing observer helper on repeat installation. Codex trust stays with the user. Tests use temporary provider directories, never global provider configuration.

Historical Codex discovery rotates 16 older date directories per scan (up to 366 directories within the newest eight year directories), while checking the last three UTC dates each time. Previously watched logs stay watched outside the current batch; only recently modified, workspace-matching, supported records qualify. Connections reports scan progress. This improves resumed old threads without inferring window membership.

Validation: 36 focused tests, typecheck, production bundles, browser checks for generic-working impacts/projectiles, all nine starter selections, attention stops, hook installation controls, 320px layout, and the existing real VS Code terminal/webview integration. Four refreshed, labelled demo screenshots document the result. Live Claude native-chat, approval/subagent coverage and durable attachment restoration remain outstanding.

The repository was initially private; it became public in the 0.3.0 increment. Actions run 37970945659 could not start its job because of account billing/spending restrictions; local checks ran successfully. Billing was not changed.

## 0.1.2: stable teammates and an activity journal

`src/placement.ts` reserves a position per visible session while the guild view is open. Removing, linking or reordering another session no longer teleports surviving actors. Freed slots can be reused; later clearings remain reachable even when earlier ones empty. Attention sorts the roster independently of map placement. This is presentation state, not persisted window membership, and resets when the view is recreated.

`src/journal.ts` records the last 32 accepted event categories per tracked session, with original timestamps and observation source. It retains no chat text, commands, paths, tool IDs or tool payloads. Consecutive generation pulses coalesce. History is bounded by the existing 128-session store, pruned with evicted sessions and never written to disk. The Activity tab explains the selected actor's current motion and lists observations; up to eight recently closed attached sessions can be selected there. Demo history is isolated and labelled simulated.

The reducer now explicitly reports whether an event was accepted. Duplicate, late settled-turn and already-ended tool events do not enter the journal or refresh source evidence. Known tool completions arriving after an unnumbered turn finishes cannot restart its animation. Source formats without turn IDs still cannot provide perfect ordering for every unknown tool.

Validation: 32 focused tests; browser checks for actual patrol movement, approval stops, stable survivor coordinates, sparse clearing navigation, journal contents, closed-session inspection and narrow controls; a real VS Code terminal test confirms accepted shell events reach the journal. Browser checks start their own disposable local preview server. Journal screenshots produced by browser fixtures are test replays, not captures of a live user's chat.

## 0.1.1: visible work and session management

The owner reported Eevee standing still while Codex was thinking/outputting. Generic Working now follows a short checked patrol using Walk frames. Explicit editing retains dummy attacks; approval/input, unknown stale state, lost observation, Quiet and reduced motion stop movement. Native reasoning/assistant record metadata produces a `pulse` that refreshes observed activity without inspecting or retaining text, clearing attention, or claiming completion.

Connections now supports explicit agent-to-terminal links, unlinking, removing a session from the guild and rescanning. A linked terminal is represented by its agent in the map; both identities remain intact. Several agents can share an explicitly linked terminal. Closing a terminal removes the link without declaring the provider session ended. Removal persists for this activation even when direct hooks arrive; reattachment is deliberate. Links are activation-local and must be restored after reload.

Source switching lives in `src/sessions.ts`. Hook events take priority over transcript replay. If hooks have been quiet for two minutes, a fresh transcript event newer than the last hook can recover observation; elapsed time alone never changes the outcome. Switching sources clears incomplete tool bookkeeping and labels fallback history partial. Missing/read-failed files show Observation unavailable; disabling observation immediately shows Observation paused. Reappearance revalidates workspace/client metadata. The scan reports watched-file, unsupported and error counts. Claude's `CLAUDE_CONFIG_DIR` is honored.

Validation: 26 tests, TypeScript, browser checks including actual patrol displacement/approval stop, link visibility, narrow management controls, and a real VS Code terminal/link lifecycle test. A historical replay of two actual native Claude 2.1.289 files produced 87 tool starts, 88 tool ends and 15 turn finishes from bounded tails. These files were approximately 49 and 72 hours old, so they are deliberately excluded from automatic live discovery. This proves decoding of actual native records, not a live Claude session. The sanitized replay report stays in ignored artifacts.

## Implemented

- VS Code extension with terminal discovery, actual shell command start/end and terminal closure.
- Authenticated local event receiver and separate Codex/Claude observer. New terminals receive a window registration ID. Unbound hook events remain candidates until explicitly attached.
- Bounded, read-only native transcript observation for recent workspace chats, with explicit candidate attachment and client/source labels.
- Provider normalization, concurrent tool tracking, attention, turn outcomes, child identities where supplied, bounded deduplication and stale-status labels.
- Thunder Meadow with conservative tree/cliff exclusions, checked short movement paths, attacks against a training dummy, directional PMD sheets and per-frame shadow anchors.
- Eevee, Riolu and Ceruledge, portraits, character selection, source-panel/terminal navigation, quiet/reduced-motion modes, credits and isolated demo mode.
- Hook setup preserves unrelated settings, previews the result, backs up the file, checks for concurrent edits and supports surgical removal.

This slice uses TypeScript, DOM controls and Canvas, with esbuild. React/Vite from the proposal are unnecessary for the current small UI. The code, event reducer and renderer remain separate.

## Evidence and support

| Surface | Evidence | Status |
| --- | --- | --- |
| VS Code terminal | Real Extension Development Host: terminal open, shell integration command, exit and close; webview JavaScript ready handshake | Verified locally |
| Claude CLI startup | Installed CLI emitted SessionStart through a temporary observer configuration before rejecting empty print input; no inference submitted | Startup verified; live turns unverified |
| Codex app-server startup | Installed binary initialized and accepted thread/start with isolated CODEX_HOME; no hook event observed; no inference submitted | Startup protocol verified; observation unproven |
| Claude native VS Code chat | Actual 2.1.289 records replayed through parser; 2.1.292 schema inspected; synthetic turn/tool fixtures pass | Historical records verified; live connection unverified |
| Codex native VS Code chat | Read actual 0.162.0-alpha.2 session transcript; 2 new events written during a 15-second probe, no read errors | Native transcript observation verified; hooks/approval coverage unverified |
| Two windows | Two actual receivers and observer subprocesses: bound event reaches one; unbound event remains a candidate in both | Routing verified; two full interactive editor windows still need live testing |
| Other/nested tools | Terminal observes coarse shell activity; semantic detail needs hooks | Limited |
| WSL / SSH / containers | Not exercised | Unverified |

Run `npx tsx scripts/probe-clients.ts` for the startup probes. Their saved summary contains only provider, result and normalized event kinds. They do not submit a model prompt or use permission/trust bypasses. CLI probes do not prove IDE chat support.

## Behaviour and limits

`src/core.ts` owns state; `src/provider.ts` discards prompts, arguments, results and paths before IPC. Provider IDs are hashed. A tool ending does not complete its turn. A freshness timeout never produces success. Generic commands report exit status, not inferred test outcomes.

The receiver binds loopback, authenticates with a random token, rejects browser Origin headers and unknown payload fields, and limits request size. There is no raw event log. Local registration files are bearer capabilities. The observer checks up to 32 registrations and exits quietly within 1.5 seconds if delivery fails.

Manual-only attachment is activation-local; workspace auto reconnection is described above: VS Code workspaceState can be shared by windows on the same folder, so restoring attachments from it risks cross-window binding. Reattach unbound chats after reload. Cosmetic character choices are saved per workspace/provider-session ID. Generic terminal identity lasts for the activation.

The store is capped at 128 sessions and bounded event/tombstone sets. Full process reconciliation and attachment restoration across extension reload remain future work. Some provider events lack turn IDs, limiting perfect ordering across turns. Child activity without a child ID cannot be assigned merely from timing. Agent/terminal grouping is explicit; no ownership is guessed from folder or timing.

Source navigation opens a terminal or the provider's panel. Exact native-chat conversation focus is not claimed. Hook installation is offered through the extension; trust is never silently granted.

## Native transcript fallback

`src/transcripts.ts` reads activity structure from local Codex/Claude JSONL files. Prompts, message text, tool arguments and outputs are discarded; paths are used locally for workspace filtering, and only the project basename is displayed. Nothing is uploaded. Disable `pmdAgents.observeLocalChats` to stop reading, then reload to clear retained session state.

Discovery checks the last three UTC Codex date directories, bounded batches of older folders (see 0.2.0 above), and each workspace's Claude project directory. It considers files modified within 12 hours, scans at most 64 recent candidates and tracks at most 16 matching sessions. Each initial read and polling read is capped at 1 MiB; partial history is labelled. Byte offsets remain stable across split UTF-8 reads; truncation resets parsing. Unsupported versions are skipped. Tested/inspected version families: Codex 0.153/0.159/0.162, Claude 2.1.289/2.1.292. These local formats are private and may change.

Native sessions initially arrive unbound; workspace auto mode can attach eligible records as described above. Directory equality does not establish native-window ownership. Non-startup hooks take priority; fresh transcript recovery after hook silence is described above. A missing hook with no newer evidence produces stale status, not fabricated completion. Transcript-only observation does not prove approval waits, child identities or exact-chat focus. Remote hosts require logs in that extension host's filesystem.

The sanitized `artifacts/transcript-probe.json` records 29 tool starts, 28 tool ends, one failure and one new turn from a local Codex VS Code session, including two events written during the probe. It contains no chat text or paths. Run `npx tsx scripts/probe-transcripts.ts <workspace-directory>` to repeat.

## Artwork

The importer pins SpriteCollab revision `47e5b9920bc5b2b491c53b18076300dc6813f103`, validates dimensions and directions, resolves aliases, and reads white shadow anchors. [PMD Sprite Format](https://wiki.pmdo.pmdcollab.org/PMD_Sprite_Format) defines durations in 1/60-second units. Source PNGs are unchanged.

Ignored `assets/local` contains the pack, source records, original credit files and SHA-256 receipts. Python and Pillow are required to import it. Maps and the font are downloaded from pinned public sources and verified by hash. The map's exact original ripper remains unresolved.

Eevee and Riolu sprite records identify CHUNSOFT with Unspecified licence markers. Ceruledge identifies baronessfaron with historical terms. Portrait records also name Fearless-Quit and Top_Kec. The repository's general CC BY-NC notice is not a claim that every original game sprite is licensed fan art. Artwork is excluded from Git and the VSIX.

The tree silhouette is blocked using authored geometry; no foreground mask is fabricated. Training dummies use imported Substitute Idle/Hurt sheets; older packs fall back to an original procedural prop. Move particles are original decorative effects. Six positions appear per clearing page; all sessions remain in the roster. Bounded grid routing is implemented. Map editing, NPC sparring and dungeon expeditions are not implemented.

## Validation

- TypeScript typecheck and production bundles.
- Forty-one focused tests cover state ordering, attention, redaction, source recovery, window membership/linking, bounded journal history, stable placement, native transcript parsing, asset integrity and local transport.
- Playwright: demo isolation, roster, credits, paused simulation and 320px layout; desktop and narrow screenshots visually inspected.
- Real VS Code: terminal lifecycle, shell command, webview ready and unbound hook candidate.
- Actual CLI startup probes described above.

Screenshots, probe state and logs stay in ignored `artifacts`. No paid service, global provider setting or file outside this project was changed by these tests.

## Next increment

Exercise live native Claude chat and both clients after hook setup/trust, including approval/input and child agents. Establish durable window identity for attachment restoration and improve process reconciliation before expanding maps.

## 0.4.3: workspace discovery diagnostics

A live sanitized probe saw Codex generation/tool events for the chat project, while the sole guild lease watched a different sibling project. No folder was hardcoded; the empty guild hid the mismatch. Snapshots now include current workspace display names, bounded scans count recent supported files outside that scope without exposing their paths, and the empty state explains the actionable cause. Add project folder delegates to VS Code's folder picker. Regression coverage uses random temporary project roots, separate instances and a workspace switch; no cross-workspace events are attached. Known format/version gates remain unchanged.


## 0.4.5: eleven native Friend Areas

The scenery importer decodes pinned Red Rescue Team BPC/BMA/BPL data into local
backgrounds and transparent palette-bank strips. Native integer tick durations
replace the guessed stone timing and authored meadow breeze. Nine maps animate;
Mushroom Forest and Rainbow Peak contain no native palette/tile cycles.
`npm run import:scenery -- --output <pack>` updates only maps and receipts,
preserving imported species. New installs include all eleven areas.

Navigation accepts a union of floor polygons; each map has six reachable work
stations whose training targets also lie on safe floor. Stable meadow/forest ids
and legacy millisecond layers remain supported. Quiet/reduced-motion and hidden
view scheduling still govern animation, independently of observed agent status.
Sources, derived maps and animation strips remain excluded from Git and VSIX.

Validation: 63 TypeScript tests, three decoder fixtures, typecheck/build, and
browser checks for every map's actual animated pixels without agents, Quiet,
reduced motion, training routes, storage, session placement and narrow layout.


## 0.5.0: Explorer widget and Windows desktop companion

A `WebviewViewProvider` contributes a default-visible Explorer guild. The full
editor guild remains available. Both use the existing renderer/session snapshot;
compact mode keeps the map, Friend Area selector, Quiet and Open guild controls.
Map/Quiet preferences broadcast across all surfaces and persist per workspace.
View message handlers are disposed on remount; delayed asset reads cannot revive
views or helpers after disposal.

A Windows x64 WinForms helper hosts the same renderer in the installed WebView2
runtime. It is built from `src/native/PmdWidget.cs`, with a hash-pinned SDK. The
extension starts one hidden helper per local window via inherited JSON pipes;
there is no desktop HTTP/control listener. An activation-unique accessibility
label on the PMD status-bar item identifies the owner among windows of the same
VS Code executable. Win32 window properties and process identity guard against
handle reuse. No folder/title matching and no change to provider session scope.
The status item must be visible for initial matching; an unmatched helper still
supports manual pop-out and retries matching. Once bound, the label is normal.

`IsIconic` drives automatic pop-out, not the VS Code focus/active flags. The form
is resizable, always on top, and automatically shows without taking focus. Its
own minimize/close dismisses it until manual show or the next owner minimize
cycle. Owner restoration hides it; owner close or pipe EOF shuts it down. Tray
controls recover a dismissed widget. Bounds are clamped to an available monitor.
Unique WebView2 cache folders are removed on child close. The setting can stop and
restart the helper without affecting observation or the sidebar.

Virtual HTTPS origins map only packaged UI and the configured artwork pack;
external requests, navigation, downloads, popups and permissions are blocked.
Only ready, scene, quiet and open-guild messages cross from the native view.
Missing native/runtime support leaves the sidebar available. Non-Windows,
non-x64 and remote hosts skip the helper; trust restrictions remain unchanged.

Validation includes 63 source tests, typecheck/build, existing full-guild browser
regressions, compact 260x240 layout/live-feed/motion/control checks, real VS Code
Explorer resolution and native ownership binding, two independent native owner
windows with minimize/dismiss/restore/close checks, actual WebView2 artwork loads,
and packaged-helper startup/pipe-EOF cleanup. Screenshots and test profiles stay
under ignored artifacts. Artwork remains outside Git and the VSIX.

## 0.5.1: release preparation (12 October 2026)

The README now leads with installation, supported-platform limits and the
separate artwork requirement. SETUP.md covers missing assets, default local
observation, optional hooks, updates, disabling and uninstalling. Original code
has a proprietary installation/use licence; third-party rights remain separate.

Packaging derives its version from package.json, rejects files outside a fixed
16-file allowlist, compares shipped code/native/licence bytes to the build and
writes a SHA-256 checksum only after verification. The package-install harness
uses the installed VS Code CLI wrapper (including versioned installations), an
isolated profile and extension directory, synthetic provider records and an
explicitly empty artwork folder. It loads the installed VSIX's extension bytes
in the VS Code test host; source test code stays outside the VSIX.

Validation: typecheck and 63 source tests passed. A fresh-profile VSIX install
passed Explorer/full-guild initialization, native ownership binding, synthetic
Codex auto-attachment, real terminal shell events and overlapping-lease recovery
without inheriting the developer's artwork. This does not validate a new user's
rights to download artwork, a fresh upstream artwork import, live Claude, or
remote/non-Windows hosts. Existing 0.5.0 runtime/UI coverage remains applicable;
the application runtime source is unchanged.

After the risk discussion, the owner explicitly authorised the GitHub release
on 12 October 2026. Version 0.5.1 publishes the VSIX and checksum with installation
instructions and support limits. Publication does not establish artwork clearance.

## 0.5.2: fresh windows, connections and training (12 October 2026)

The previous fresh-profile test explicitly opened the sidebar. Removing that
action reproduced a startup failure: activation alone did not reveal the widget.
Startup now reveals the Explorer view with preserved keyboard focus; the default
`autoShowWidget` setting can be disabled. The integration test waits for natural
activation and view initialization without calling Activate or Show Widget.

Claude 2.1.77, 2.1.295 and 2.1.296 were rejected by the old version allowlist.
Their actual record schemas were inspected before adding support. Live no-tool
turns on installed standalone CLI 2.1.77 and the VS Code bundled 2.1.296 executable
each produced turn, pulse and finish events with no read errors. Native VS Code
2.1.295/2.1.296 tool records were replayed, and native Codex
0.162.0-alpha.17.2 supplied live events. Running the bundled Claude executable is
CLI evidence, not an end-to-end test of its native chat UI. Live native approval
and child flows remain unverified.

Hooks gain workspace membership when matching transcript metadata arrives,
without replacing hook activity with stale replay. Direct hook startup retains
window membership. Automatic attachment still retries continuously; exclusions,
overlap and unavailable observation now have specific candidate explanations.
No folder equality is presented as proof of native-window ownership.

Both importers now include available Strike, QuickStrike, MultiStrike and
SpAttack alongside Attack/Shoot. Training rotates unique source sheets with
their native durations, anchors and hit frames. CopyOf aliases share a move.
After travel or attention the attack restarts at the beginning. Quiet/reduced
motion still stop training. The local upgrade command preserves the roster and
maps, validates every sheet and records pinned source receipts. Existing packs
without optional combat sheets still work.

Validation: 67 source tests, typecheck, browser regressions, compact widget
checks and native QuickStrike/MultiStrike/SpAttack canvas checks passed. The
packaged VSIX passed automatic startup, synthetic Codex/Claude attachment and
streaming, real terminal lifecycle/shell events, native window binding and
lease-failure recovery in a fresh profile with no inherited artwork. The shared
22-species local pack was upgraded and validated; artwork remains excluded from
the VSIX and Git. Native minimize/restore code is unchanged from the 0.5.0 audit.

## 0.6.0: every Friend Area (12 October 2026)

The Friend Area dropdown grows from eleven maps to 73: all 57 Red Rescue Team
Friend Areas and 16 Explorers of Sky areas. `scripts/rescue_maps.py` decodes any
Rescue Team ground map from the pinned pret/pmd-red revision: BPA tile animation
(slots follow the static tiles; slots 0-1 animate at d+1 ticks per frame),
two-layer maps (layer 0 on top) and the BMA collision layer (per row, a command
below 0x80 gives cmd+1 open tiles, otherwise cmd-127 solid, XORed with the row
above). `scripts/sky_scenery.py` decodes pinned pret/pmd-sky maps through
skytemple-files and its collision layer; without skytemple-files the importer
skips the Explorers maps and keeps every Rescue Team map.

New maps walk on the largest open native collision region; six Explorers maps
without collision use authored zones. The original eleven keep their authored
zones and identical training stations. Terrain is built on first use, zone tests
check bounding boxes first, maps with many collision rectangles use a per-pixel
floor mask, and station reachability uses one grid search. Building all 73
terrains takes about four seconds; the pack limit rises from 11 to 128 maps.

Validation: typecheck; navigation tests (six reachable stations and safe dummies
on all 73 maps, routes between every pair); the full scenery import into a copy
of the development pack; browser checks. `receiver.test.ts` hangs on this machine
on main as well (an installed guild holds the receiver port) and is unrelated.

## 0.7.0: favorites and varied spawns (13 October 2026)

New teammates were always Eevee or Riolu: without a stored choice, the view hashed
the session id into the pack's first three species. The host now assigns a Pokémon
once, when a session first appears in the guild (`src/favorites.ts`). It reviews
the species already on active teammates, then picks the first favorite in the pack
that nobody is using, then a random unused species, and only reuses one when every
species is taken. Choices persist in workspace state as before; a choice whose
sheets left the pack is replaced.

Favorites are an ordered `pmdAgents.favorites` setting of Pokédex form ids. The
storage system adds them from any species' menu or form list and orders them in a
**Favorites** tab beside Guild team. Favorites missing from the pack import in the
background through the existing pinned, receipt-recording importer.

Validation: five favorites unit tests (order, skipping missing and taken species,
randomness past the pool, stability, sanitising); the VS Code integration test
spawned Squirtle and Charmander from favorites (skipping Pikachu, not in the pack)
and then a random unused Charmeleon; browser checks add, list and order favorites.

## 0.7.1: favorites panel (13 October 2026)

The Favorites tab became a scrolling list with cut-off controls and mixed sprite
heights. It is now a grid of tiles in priority order: one icon set drawn at one
height, numbered, fitting 35 favorites without scrolling. Tiles reorder by drag
or Alt+arrow keys; clicking a tile opens its ready forms and Remove. Clicking
anywhere outside an open Pokémon menu or the favorite editor closes it.

Validation: browser checks for the tile title, form editor and click-outside;
a real-Pokédex rendering of 35 favorites measured no grid overflow and a single
30px icon height; drag from #3 to #1 sent the reordered list to the host.

## Auto-attach recovery and unique spawns (28 December 2026)

Automatic attachment had stopped in every window on the owner's machine. Two
independent causes were reproduced from its real state:

- A crash on 9 December left one zero-filled file in `instances/workspaces`.
  `WorkspaceLease` treats an unreadable lease as a possible live window and pauses
  all automatic membership, but it never let that lease expire. Hook events reached
  the receiver and were then left unattached. An unreadable lease now expires by
  file modification time after the same 30 seconds as a readable one. A live
  window rewrites its lease every four seconds, so a fresh unreadable lease still
  pauses attachment.
- The transcript reader accepted only listed patch versions, so each client update
  stopped discovery. It now accepts Claude 2.1.x from 2.1.77 and Codex 0.x from
  0.153. Other major versions, and Claude minor versions, stay unsupported. A
  structural survey of local logs (no contents printed) covered 20 Claude versions
  from 2.1.77 to 2.1.358, and Codex 0.153.4, 0.169.0-alpha.11.1 and
  0.180.0-alpha.5.1. The record fields the decoders use were the same throughout.
  The trade-off is that a format change within these lines would show missing
  activity instead of an unsupported message.

Two teammates could also share a Pokémon: a shiny or Mega form counted as a
different one, and a new agent could take the Pokémon of a chat that was only
closed for a while. Uniqueness is now by species. The owner's rule is that an agent
keeps its Pokémon and new agents take another one, so saved Pokémon of Codex and
Claude chats stay reserved while they are away. Closed terminals and finished child
agents cannot return and reserve nothing. When reservations cover the whole pack,
the oldest is shared first. Duplicates saved by earlier versions are left alone.

Validation: regression tests for each cause; a live native Claude 2.1.358 chat was
discovered and attached by the watcher against the real log directory and a copy
of the damaged lease directory; the VS Code integration test starts with a
zero-filled day-old lease. The local-pack provenance test failed on the development
checkout, before and after this change. The files were not missing, as first
recorded here: the scenery importer had written receipts for Explorers of Sky maps
under names it never used for the files. The section on moves
and animations records the fix.

## Files left by dead windows (28 December 2026)

A window removes its registration and lease only on a clean shutdown. The owner's
registry held 13 registrations, most from dead windows, the oldest 78 days old. The hook
script contacts at most 32 registrations and a lease check gives up above 256 files, so
enough crashes would have silently stopped hook events and automatic attachment. A
starting window now removes files whose process is gone, and damaged or temporary files
older than one minute. A file whose process ID is alive is always kept.

## Moves and animations: stage 1 of 1.0.0 (28 December 2026)

Training now uses each Pokémon's own moves. The pack importer decodes 269 effect
strips, 355 learnable moves and 385 learnsets from the pinned pret/pmd-red data.
`moves.ts` picks up to three ordinary moves and one strong one from the learnset,
or from the Pokémon's types when it has no attack there or is newer than
Generation III. `battle.ts` times a move from native hit frames and effect
durations. Editing, thinking and working use ordinary moves; running a command
charges and uses the strong one. Resting teammates hold idle poses and sleep after
a minute. A move says what kind of activity was observed, never that it succeeded.

Choices that differ from the game:

- Effects are cut to 192 × 192 around their attachment point, so Surf and falling
  rocks are shorter. Full-screen backgrounds are not imported.
- A projectile takes 220 ms to land and holds its last frame if its strip is shorter.

The scenery importer had two faults, both fixed. It wrote receipts for Explorers of
Sky sources under names it did not use for the files, and refreshing scenery
without skytemple-files dropped those maps from the manifest. Refreshing now
repairs the receipts and keeps the maps.

A review of the whole branch found cases the plan had missed, now fixed with tests:

- An unusable optional sheet (for example Lopunny's Cutscene `Pose`) stopped the
  whole import. It is now skipped and named; a failed download still stops it.
- The scenery importer wrote an indented manifest, which could pass the 16 MB limit
  at roughly 90 Pokémon. It now writes compact JSON and refuses to replace a
  manifest with one too large to load.
- An effect or pose that fails to load no longer covers the guild, and its Pokémon
  is drawn idle.
- Teammates fall asleep in Quiet mode again, and moves without a hit effect show
  particles in their type's colour.

Measured with 55 Pokémon and 73 maps on the owner's Windows machine, medians of 5
pack loads and 12 page loads:

| | 0.7.2 pack and code | Stage 1 |
| --- | --- | --- |
| Pack on disk | 32.5 MB | 47.2 MB |
| `manifest.json` | 1.1 MB | 2.5 MB |
| Load and validate the pack | 128 ms | 160 ms |
| Page start to first frame with six teammates | 103 ms | 135 ms |

Pack files are now validated 16 at a time; one at a time took 585 ms with the
indented manifest.

Validation: `npm run check` (102 tests, including the local-pack provenance test);
17 Python importer tests; browser, training, widget, native, extension and
packaged-install tests. The training test covers a projectile landing on the
Substitute, charging before the strong move, a move finishing across an activity
change, an approval clearing every effect on one frame, rest poses, and a pack
without moves behaving as before. The VSIX holds 16 files with no artwork or move
data.

## Dungeon, terrain and second screen: stage 2 of 1.0.0 (28 December 2026)

Working agents leave the base for a generated floor in one of ten Red Rescue Team
dungeons. The [design](superpowers/specs/2026-12-28-living-dungeon-design.md) and
[plan](superpowers/plans/2026-12-28-stage-2-dungeon.md) hold the decisions. Decided while
building:

- An expedition ends 20 seconds after the last agent goes idle, not at once. "Everyone is
  back at base" includes the walk, and a quick follow-up prompt must turn a lone agent round
  instead of moving it to another dungeon.
- The camera follows an agent inside once it has been there for a second, so a quick command
  does not flash the view. The card changes at once.
- When an agent stops for you, anyone heading for that spot or fighting on it chooses another.
- An agent without an event for 30 minutes neither holds the floor nor attracts Auto. Without
  this, one dev server keeps the same dungeon all day, and an approval left open in a dead
  session keeps the camera. Its card stays red. "Status unconfirmed" starts after two minutes,
  which is too soon: a long build would come back to a different dungeon.
- Views place agents directly on first display or when a floor is replaced under them.
  Otherwise they enter by the stairs.
- Auto follows agents that need approval or input. A failed turn is marked red but does not
  hold the camera, because it can stay failed for hours.
- Auto prefers agents at work over one that has just finished.
- Agents keep a tile of distance from other agents' battles while there is room.
- A damaged wild Pokémon is dropped and named under Connections; the dungeons stay.

Measured on the owner's Windows machine with the 12-Pokémon development pack:

| | Without dungeons | With dungeons |
| --- | --- | --- |
| Pack additions | | 0.8 MB of tilesets and data, 1.8 MB of wild sprites, 8.6 MB of source records |
| Page start to first frame, eight agents, median of 13 | 221 ms | 248 ms |
| Average frame, eight agents at 460 × 440 | | 0.4 ms (limit 4 ms) |

Loading and validating that pack takes about 110 ms. `manifest.json` is 1.3 MB.

Every species in the development pack (12 roster, 40 wild) and in the owner's installed pack
(55) resolves to a movement type.

Validated on 28 December 2026: `npm run check`, the 26 importer tests, `test:browser`,
`test:training`, `test:widget`, `test:dungeon`, `test:native`, `test:extension` and
`test:package` all exit 0. The packaged VSIX has 16 files and no artwork or game data.
The owner's installed pack has not been upgraded.

An independent review of the branch found five problems, now fixed with tests that failed first:
Pokémon drawn twice after returning to base, no dungeon in the desktop widget while the Explorer
widget is closed, a pack left locked by a failed `import:wild` download, cards frozen while the
Friend Area menu has focus, and the dev-server case above. Checking the download fix also showed
that a lock being deleted on Windows was reported as an error; writers now wait for it.

Not in this stage: errors and traps, partners, to-dos, web search, failed and interrupted
scenes, deeper floors. The label always says Floor 1.

## The remaining scenes: stage 3 of 1.0.0 (28 December 2026)

Every action in the [design](superpowers/specs/2026-12-28-living-dungeon-design.md) now has its
scene: web searches, plans, errors, subagents, failed and interrupted turns, and deeper floors.
The [plan](superpowers/plans/2026-12-28-stage-3-scenes.md) holds the decisions. Decided while
planning and building:

- No new hooks. Errors, plans and searches are read from the events and transcripts already
  observed, so nobody has to install or trust anything again.
- An action that is over before a scene could start still shows for 1.6 seconds.
- Codex's `exec` tool counts as running a command. A script that only computes something looks
  like a command too.
- Once hooks have reported a subagent of an agent, that agent gets no stand-in partner. A
  subagent ends just before its call closes, and it must never be shown twice. If hooks miss a
  later one, it has no partner.
- A partner hurries when it has a longer way to walk than its agent. For up to a second after
  joining it can be four tiles away instead of three.
- A deeper floor waits until somebody is at work, so the last action of a turn does not swap the
  floor under agents walking out.
- A new floor shows a black card with its name for 1.2 seconds instead of a walk to the stairs.

An independent review found three gaps between parts that had only been tested apart, and two
smaller ones that broke a stated rule. All are fixed with tests that failed first:

- With hooks installed, transcripts were ignored, so errors, failed turns and Claude
  interruptions were never shown. Transcripts now supply those three while hooks supply the rest.
- Reading a very long turn again could count its actions and errors twice.
- An error arriving with a new floor lost its trap. The dungeon also holds still under the title
  card now, so the trap is seen.
- An agent called back while warping could stay half faded, and the first subagent that hooks
  reported was briefly shown next to its stand-in.

Left as they are: the first long-range move of a session can miss an effect that is still
loading, and after one of two parallel tools fails the error label stays until the next action.

Known limits: a background subagent whose call has returned is invisible without hooks; a
subagent with a card disappears when it ends rather than walking out; agents that start at the
same moment overlap briefly at the stairs.

Average frame with eight agents and three partners at 460 × 440: 0.48 ms (limit 4 ms).

Validated on 28 December 2026: `npm run check` (228 tests), the Python importer tests,
`test:browser`, `test:training`, `test:widget`, `test:dungeon`, `test:native`, `test:extension`
and `test:package` all exit 0. The packaged VSIX has 16 files and no artwork or game data. The
pictures in `docs/screenshots` show simulated sessions. The owner's installed pack does not have
the trap picture yet; without it, a Pokémon is hurt but no trap is drawn.

## Wild Pokémon for every dungeon (28 December 2026)

Each dungeon had four wild Pokémon that came round in a fixed order. Now 931 species live in the
ten dungeons, 68 to 165 in each:

- A dungeon also takes in the Pokémon of related Red Rescue Team dungeons. Mt. Blaze has those of
  Mt. Blaze Peak, Fiery Field and Magma Cavern.
- A species that none of those lists, including everything after generation 3, goes where its types
  fit best. `assets/dungeons.json` holds the weights. Its first type counts a little more than its
  second, and a tie places it in both. This is a choice made here, not data from a game.
- Legendary and mythical Pokémon do not appear.
- Each floor draws 32 of the residents from its seed, so every view and window shows the same
  ones. A newcomer is a random one of those that have not appeared lately.
- 57 species have no finished sprites or portrait in SpriteCollab and are skipped by name. The
  importer picks them up when the pinned revision moves on.
- A species' data is a file of its own in the pack's `wild` folder. The host reads only the 32 a
  floor needs, so loading does not slow down with the number of species. Importing moves
  wild Pokémon out of the manifests of older packs.
- 0.7.2 and earlier cannot read dungeon data with this many residents. Upgrade the extension
  before the pack.

## Music and sound effects (28 December 2026)

See [the design](superpowers/specs/2026-12-28-music-and-sound-design.md).

- `npm run import:sound` reads the game's own sequences and samples into the pack (1.5 MB).
  `src/m4a.ts` plays them live, so there are no audio files to convert.
- Each dungeon has its Red Rescue Team song and each Friend Area its own. Explorers of Sky areas play the
  rescue team base theme, because their music is not in the source.
- Moves, hits, faints, traps, warps and stairs use the game's effects. The followed agent is loudest,
  others on screen are quieter and those off screen are silent. A cue plays when an agent starts to
  need you, and never when a turn finishes.
- Music and sound effects each have a switch and a volume, all user settings, and both start on.
- One view plays at a time: the full guild, then the desktop widget, then the Explorer widget, in
  the VS Code window used last. Quiet silences it. The Sound panel says which view is playing.
- The cues were chosen from the names and calls in the game's source and have not been compared by ear with a console.

Validated on 28 December 2026: `npm run check`, the Python importer tests, `test:browser`,
`test:training`, `test:widget`, `test:dungeon`, `test:native` and `test:extension` exit 0. The browser
scenarios measure the real audio output for music, moves, the attention cue, Quiet and another view.
All 380 songs and effects render without an error.

## README, recordings, clip and site (28 December 2026)

- The former README is the [technical guide](TECHNICAL.md). The new README is for people who want to
  use the extension.
- `npm run record` stages simulated sessions on a stepped clock and records the real guild, so the same
  run looks the same each time. It produces the two README animations and the site's clips.
- `docs/index.html` with `docs/site` is a static page for GitHub Pages, served from `docs`. It loads
  nothing from other hosts. Each section is a floor with a recorded scene; Quiet and reduced motion stop them.
- `docs/site/tour.mp4` is a ten-second clip made from the same recordings. Its music is a Happy Beats
  track from ende.app, not the game's.
- The page was checked in Edge at 1440 × 900, 1280 × 600 and 390 × 844. It will be published at
  https://kevanwee.github.io/pmd-agents/ with 1.0.0.

## Standing wild Pokémon, varied moves and sound on by default (29 December 2026)

- An opponent used to appear beside an agent once it stopped. Now a floor starts with about two wild
  Pokémon in each room, except near the stairs. An agent walks to the nearest free one, and others walk
  around it. A web search uses the same Pokémon from three tiles away. If nothing suitable is free, one
  fades in at least four steps away when the floor has room.
- A fainted Pokémon is replaced after 2.5 seconds elsewhere, at least four tiles from every agent. A
  Pokémon that an agent leaves stays, with the hits it has taken.
- On 60 simulated small floors with one agent, the first fight began after 1 second (median, longest 2.6)
  and the next one 2.6 seconds after the last (median, longest 6.8).
- Commands always used one move, and newer species shared a list for their type. Now 984 of 1,025
  species have eight attacks: up to five for edits and three for commands. The rotation carries on
  from fight to fight and floor to floor.
- `npm run import:scenery` completes short move lists from the main games' level-up moves, then from
  machines, own type first. Only moves that Red Rescue Team can draw are used. An older pack still
  works and keeps the lists by type.
- Upgrade the extension before the pack: 0.7.102 and earlier refuse move data with this many species.

## A wider camera and one place to choose a Pokémon (29 December 2026)

- The dungeon camera has three distances and opens at the middle one. The closest is the former default.
  The buttons are on the map, so both widgets have them too.
- The species menu beside a selected session is gone. The Pokémon PC does the same and shows every form.
- The narrow test screenshots showed Pikachu with Eevee's portrait. That was the test's stand-in data,
  not the extension; the test now uses Pikachu's own artwork.

## One scene in every view (29 December 2026)

- The full guild, the Explorer widget and the desktop widget each ran their own fights on the shared
  floor, so they showed different wild Pokémon and different battles for the same events. Now the
  extension host runs one scene and every view plays it back, about a tenth of a second behind.
- `src/stage.ts` runs the dungeon and the Friend Area and describes the scene 20 times a second.
  `src/playback.ts` smooths those frames in the view. Each snapshot also carries the current frame, so
  a view that opens late joins the scene in progress.
- **Auto** follows the same agent in every view. An agent you pick, the zoom and the page of a busy
  Friend Area still belong to one view.
- The host stops when no view is visible, when everyone is at rest, in Quiet and with reduced motion.
  A new floor waits behind its title. The demo runs inside the view that started it.
- A pack without dungeons shares who walks where, but its training moves at the base still run per view.
- Alternatives: running the same random numbers in every view drifts apart as soon as one view is
  hidden or opens late, and letting one view lead breaks when that view closes.
- With eight agents and three helpers on a large floor the host uses 4 ms of processor time a second
  and sends about 100 KB a second to each visible view. The desktop helper took all of 200 frames sent
  at that rate, none more than 65 ms after the one before, using 35 ms of processor time a second.

## Red Rescue Team menus (29 December 2026)

- The whole interface now looks like the game's menus: framed windows on its dark blue fill, yellow names,
  and the arrow on the choice under the pointer or keyboard focus.
- `scripts/rescue_ui.py` decodes the frames in five colours, the arrows, the selection corners, four icons
  and the font. It writes the TrueType file itself, so the importer still needs only Pillow. A test draws
  each sample letter with FreeType and compares every pixel.
- The content security policy did not change. The files load from the pack like the other artwork, and the
  native test checks that the desktop widget loads the font.
- A pack from before this change keeps working with plain CSS frames in the same colours. The browser checks
  cover both looks at 1440, 538 and 320 pixels.
- In a narrow window the Pokémon PC header is two short rows, with the search field on the second.

## Remembered zoom and pop-out size (29 December 2026)

- Each view kept its zoom only while it was open, and the pop-out always opened at the size in its
  settings. Both now come back in the next VS Code window, in any workspace.
- `src/remembered.ts` keeps them in the extension's global state: one zoom per view, because a level that
  suits the full guild is too close for the pop-out, and one size for the pop-out.
- Alternative: writing the new size into the settings. The width and the height are two settings, so each
  resize would pass through a half-changed size and resize the pop-outs of other open windows.
- Changing either size setting forgets the remembered size, so a setting never looks ignored.

## New recordings, site look and roadmap (29 December 2026)

- The README animations and screenshots, the site clips and the ten-second tour show the current battles
  and the Red Rescue Team menus.
- `npm run record` films the site's scenes at a closer zoom than the views open at, so the Pokémon stay
  readable behind the text.
- `docs/ROADMAP.md` is a proposal, not a commitment.

## A live map on the site (29 December 2026)

- The owner allowed game artwork on the site and chose a live map over a recorded clip for each section.
- `src/site/map.ts` runs the extension's own dungeon with eight simulated agents on one large floor and draws
  it with `src/webview/painter.ts`, which the guild now uses too. `npm run build` writes `docs/site/map.js`.
- Scrolling moves the camera (`src/site/journey.ts`): the whole floor first, then the agent that each section
  is about, then the whole floor again. The trap goes off when the reader arrives at Errors. Pokémon on the
  map and on the text boxes can be clicked. Reduced motion stops everyone.
- `npm run import:site` copies the menu frames, cursor, font, one dungeon, 8 agents, 18 wild Pokémon and the
  moves they use from the local pack, and 26 Pokémon for the text boxes from the pinned SpriteCollab revision.
- [INSTALL.md](INSTALL.md) is written for a person or a coding agent; the site and README offer a prompt that
  points to it. Its download and checksum steps were run against the published 0.7.2 release.
- The tour is cut to the game's "Rescue Team Base" at 130 beats a minute, rendered from the pack by `src/m4a.ts`.

## Pop-out clean-up and remembered choices (29 December 2026)

- A pop-out that is stopped abruptly left its browser profile in the extension's global storage: 81 folders
  and about 1.7 GB on the development machine. `src/profiles.ts` removes them when a window opens.
- A profile is in use while it cannot be moved: Windows refuses to rename a folder that has an open file inside.
  Each folder is renamed first and deleted only after that worked, so a running pop-out never loses part of its
  profile. Folders younger than a minute are left alone, because their pop-out may still be starting.
- Alternative: writing the owner's process number into each profile. It would not cover the folders that exist
  already, and a process number can be reused.
- Agents attached by hand are kept per workspace by session id, so a returning chat is an exact match.
- A linked terminal is recognised by its shell's process number under the same VS Code process. A window reload
  keeps both. After a restart both differ, so a single terminal with the same name is shown as "maybe" with
  **Link to** and **Keep separate**. Two terminals with the same name give no suggestion.
- Terminal names stay in VS Code's workspace storage. Views still receive only "Terminal 1", "Terminal 2".
- Checked once in a real VS Code window with a synthetic Codex chat: attach and link, reload (both came back),
  then quit and start again (the chat came back, the link was only suggested). This is not in `test:extension`,
  because VS Code ends a test run when its window reloads and keeps no storage in test mode.

## Artwork setup inside VS Code (29 December 2026)

- The Python decoders for maps, dungeons, moves and menus are now TypeScript in `src/rescue/`, so the extension
  can set up a pack by itself. `src/artwork.ts` decides which parts a pack lacks and adds them;
  `npm run import:assets` uses the same code. Explorers of Sky areas still need Python and stay optional.
- Decoding blocks for up to half a second at a time, so it runs in a worker thread (`dist/artwork.cjs`).
- Downloads are kept in the pack's `sources` folder and the manifest is written after each part. Stopping loses at
  most the part in progress, and starting again continues it.
- Before a change, `manifest.json` and the folders of parts being made again are copied to `backups` in the pack.
- Compared with the pack made by the Python importers: all 57 Friend Areas, 269 effect pictures, moves, menu
  pictures, the font, the twelve starting Pokémon, the wild Pokémon sheets and nine of ten dungeon tilesets are
  identical. One tileset has a loop of 29 steps instead of 28; both are equally close to the game's timing.
- A complete setup from the network took 12 minutes on the development machine and wrote 111 MB.
- `npm run import:sky` was run against that code with Python 3.13: all 16 areas are identical. It needs Pillow
  before version 13, because skytemple-files 1.8.5 fails with 13.

## Wild Pokémon are met, not made (29 December 2026)

- An agent without a free opponent nearby used to get a new one beside it. With six agents some appeared within
  a tile. Replacements could also arrive four tiles away, in view.
- Now only the Pokémon standing on the floor are fought. Without a free one, the agent looks through the rooms.
  A replacement arrives at least nine tiles from every agent. In the zoomed-out full guild that can still be on
  screen, at a distance.
- Simulated for two minutes on 40 floors with 1, 2, 3 and 6 agents: arrivals within view of an agent at the
  widths of the reported screenshot fell from 2.4 to 8.8 per minute to none. Fights fell from 36.0 to 32.9 per
  minute with six agents and stayed about the same with one.
- "Status unconfirmed" now starts after ten minutes while a tool call is open, because Claude Code lets a command
  run that long. In recent local chats, six of the seven silent gaps of more than two minutes were open commands.
  Without an open call it still starts after two minutes, and so it does while an approval is open.
- A plain terminal's card says "Terminal present" instead of "At base", so it is not taken for a second agent.

## The menu font in VS Code, and wild Pokémon that walk and fight back (29 December 2026)

- VS Code gives the `body` of every webview its own font, text colour and side margins. The menu font was set one
  level above, so the sidebar and the guild showed VS Code's font; only the pop-out was right. The stylesheet now
  sets them on `body`. `scripts/preview.mjs` includes VS Code's defaults, so the browser tests would catch it.
- Wild Pokémon take short walks in their room, and one walk in four goes to another room that is not fuller. They
  keep off the paths of agents and hold still once an agent has chosen them.
- A corridor is one tile wide, so an agent and a wild Pokémon can pass through each other there: 0.04 to 0.6
  seconds a minute in simulations with 1 to 6 agents. In rooms they never do.
- After each hit that it survives, a wild Pokémon uses one of its own moves. A fight is longer for it: a lone
  agent has about 5 fights a minute instead of 8. A change of activity, or needing you, ends the answer at once.
- An agent's flinch never means an error. Errors keep the trap, and only a failed turn makes an agent faint.
- The site uses the same code, so its artwork now has the moves of its 18 wild Pokémon (3.7 MB in all).

## Bigger floors (29 December 2026)

- Floors are about three times larger: 56 by 36 tiles with 9 rooms for one or two agents, 76 by 46 with 12 for
  up to five, and 100 by 58 with 20 for more. They were 28 by 20, 42 by 26 and 56 by 32.
- With two wild Pokémon in each room, 18 to 40 walk around a floor, chosen from 48 species for each floor
  instead of 32.
- Agents walk to an opponent, a helper's side or the stairs a third faster, because the ways are longer.
- A replacement arrives at least 14 tiles from every agent instead of nine, which is outside the opening view up to
  about 1,000 pixels wide.
- One step of the scene takes 0.03 to 0.14 ms on the development machine, 20 times a second.
- The site keeps a floor of about its former size, which is the smallest one now.

## Release 1.0.0 (29 December 2026)

- The screenshots, the two README animations and the tour show the bigger floors and the walking wild Pokémon.
- In the old tour, captions went dark for a moment after some cuts. The brightness is now animated as a plain
  number, and measuring every frame shows no such dip.
- The README, the release notes and the extension's description say what the product does, without slogans.
- Checked before the release: `npm run check` (351 tests), the browser, dungeon, widget, training, site and native
  suites, the package in an empty profile, and the extension in a real VS Code window.
- Not checked live: approvals and subagents in the VS Code chats of either client.

## Subagents that run in the background or resume: 1.0.1 (29 December 2026)

- A live test in a Claude Code 2.1.358 chat in VS Code found two gaps. A finished subagent that got another message
  stayed hidden, and without hooks a background subagent was never shown.
- A closed session opens again when a newer turn starts in it. Late tool results and older events still cannot
  reopen it.
- The observer now also reads `<chat>/subagents/agent-<id>.jsonl`. It keeps the kind of tool and the time, never
  text. A subagent has the same identity there as in the hooks, so it never appears twice.
- A subagent ends at `toolEndsTurn`, a normal end of turn, an interruption or an API error. All 227 subagent files
  on the development machine, from 2.1.77 to 2.1.358, fit the first two.
- It follows the 16 most recent subagents that wrote something in the last ten minutes. It looks for new ones when a
  call starts, when it returns, and every ten seconds.
- Subagents of a session that you removed stay away too.
- Live result: start, reading, running a command, end and resume, both with hooks and from the files alone. From the
  files, a new subagent appeared about two seconds after it started.
- Not checked: approvals in either client, and subagents in Codex.

## README menus (29 December 2026)

- The activity table, the links at the top and the feature list use the game's menu frames, cursor, font and sprites.
  `npm run readme` draws them from the local artwork pack into `docs/screenshots/menus`.
- The activity table is also there as text, so search and screen readers can use it.

## A notification when an agent waits (29 December 2026)

- `pmdAgents.waitingNotice` is a number of minutes, 0 (off) by default, because a notification can interrupt.
- `WaitingNotices` in `src/waiting.ts` decides. The time counts from when you last used the window, so a request that
  you already looked at is not announced at once when you leave. One request gives one notice.
- "Using the window" means focused and recently active, so stepping away with VS Code in front still counts as away.
- An open request changes to "Status unconfirmed" after two minutes. The notice therefore says when the agent asked,
  not that it is still blocked.
- The desktop companion shows it from its tray icon. The icon stays until you return or the request is answered,
  because Windows removes the notice together with the icon.

## Open the exact chat in Claude Code (29 December 2026)

- **Open chat** uses `vscode://anthropic.claude-code/open?session=<id>`, which Claude Code documents. In 2.1.358 it
  brings up a tab or sidebar that already shows the chat, and opens a tab only when none does.
- The Codex extension 26.51218 has a similar route in its code. It is not documented, so it is not used.
- Only chats recorded by the Claude VS Code extension qualify. A terminal session would otherwise be opened twice.
- The guild still knows agents by a hash. The observer looks up the chat's id when you click, and the guild's page
  only learns whether **Open chat** is possible.
- Without local observation the button opens the Claude Code panel, as before.

## One guild for several windows (30 December 2026)

- Every local VS Code window with the same version and artwork folder shows one live guild. The approved design is
  [2026-12-30-shared-guild-design.md](superpowers/specs/2026-12-30-shared-guild-design.md).
- A named pipe decides which window hosts. It only gives a port on `127.0.0.1`, because Windows can offer a named pipe
  to other computers through file sharing: a test connected to the pipe that way before this was changed.
- Both sides prove that they know the secret in `guild.key` without sending it.
- Pokémon choices are now remembered for all windows together. What each window remembered before is taken over.
- Terminals keep their identity when a window reloads, so their Pokémon stays too.
- Automatic attachment no longer pauses for overlapping windows that share a guild. The owner approved this.

Measured on the owner's Windows machine for 20 seconds, with three Node processes of three agents each, without VS Code
and without drawing:

| | Processor time, all three | Memory, all three |
| --- | --- | --- |
| Three guilds of their own | 5.5% of one core | 276 MB |
| One shared guild | 3.1% of one core | 251 MB |

Tested with separate processes: the host was killed, and two windows closed at once. The next window continued on the
same floor with every agent and its Pokémon. Pictures of the cards at four widths were looked at.

Checked on the owner's machine in three real VS Code windows, with the packaged extension, a profile of its own and one
synthetic chat for each folder:

- All three joined one guild with a Pokémon and a workspace for each chat. The temporary file had 194 bytes.
- A focus request from the guild brought the right window to the front each time, and opened no new one.
- Three minimized windows showed one pop-out. When its window was restored, another showed it.
- When the hosting window closed, another continued on the same floor with the same Pokémon. The agent of the closed
  window left, and came back as the same Pokémon when the window was opened again.
- After the last window closed, the temporary file was gone.

Not checked: opening a chat in the Claude Code extension from another window, and a computer with several user accounts.

## A pop-out closed while it starts (30 December 2026)

- In one of three test runs that closed a window seconds after it opened, a browser process of its pop-out stayed.
- A pop-out closed within about 0.15 seconds of its start quit and removed its folder while WebView2 was still starting
  its browser. The browser then started without anyone to close it, and made the folder again.
- The pop-out now lets that start finish, closes the browser and then quits. `test:native` closes it at six moments of
  its start. Before the fix, four of them left a folder behind. The lasting process itself was seen only once.

## 1.2.1: no questions about other programs (30 December 2026)

The owner plays games with anti-cheat software and asked that nothing here ever touches a game's process. No game was
read or changed, but three places could open another program's process for a moment:

- To find its VS Code window, the pop-out opened the program of each visible window and read its path. It now gets the
  number of the VS Code process from the extension and compares it with the number that Windows gives for a window. It
  looks inside a window only when they are equal.
- A window checked whether the owner of a leftover file still ran by opening its process number, which Windows can have
  given to another program. Files are now judged by their age: running windows renew them every ten seconds, and after
  30 seconds without renewal they count as left behind.
- A hook sent its event to every registered port. It now skips registrations that nobody renews, because another
  program can use such a port.

The pop-out's browser engine also asked Windows to report when any visible program moves its window, to notice when it is
covered. That opens no process, but it is switched off too (`CalculateNativeWinOcclusion`).

One test asked Windows for the command lines of all processes with a certain name. It now checks the browser's folder.

After a crash, a window's lease can pause automatic attachment for up to 30 seconds. Before, it ended at once.

Checked: `tests/other-programs.test.ts` searches the source, scripts and tests for such calls. The built pop-out found
the real VS Code window by number, and found none when it was given another number, without showing a window. With no game open, the native, extension, shared guild,
browser, dungeon, widget and training tests passed too.
