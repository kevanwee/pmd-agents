# PMD Agents: technical guide

Everything about how PMD Agents works, its limits and how to develop it. For a quick start, read the [README](../README.md).

PMD Agents is a local VS Code extension inspired by [Pixel Agents](https://github.com/pixel-agents-hq/pixel-agents). Codex chats, Claude Code sessions and terminal jobs appear as Pokémon that rest in a PMD Friend Area and enter a mystery dungeon when they start working: exploring while they think, scouting while they read, battling wild Pokémon while they edit, and stopping when they need your attention.

[![Checks](https://github.com/kevanwee/pmd-agents/actions/workflows/ci.yml/badge.svg)](https://github.com/kevanwee/pmd-agents/actions/workflows/ci.yml)
[![Release](https://img.shields.io/badge/release-1.2.1-529b72)](https://github.com/kevanwee/pmd-agents/releases/tag/v1.2.1)
![VS Code](https://img.shields.io/badge/VS%20Code-1.109%2B-007acc)

> **[Download 1.2.1](https://github.com/kevanwee/pmd-agents/releases/tag/v1.2.1)** for local Windows x64. Game artwork is installed separately. Terminal tracking and live transcript observation of native Codex and Claude chats are verified locally. This is an unofficial fan project; publication does not grant third-party artwork or branding rights.

## Start here

The installable package is for **local Windows x64 and VS Code 1.109+**. The desktop widget also needs the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/). WSL, SSH, containers and other operating systems are not release-tested. Install the extension in every VS Code profile where you want it; new trusted windows in that profile activate it and reveal the Explorer widget automatically without taking keyboard focus. Set `pmdAgents.autoShowWidget` to `false` if you prefer to keep the sidebar hidden.

Install the release:

1. Download the [1.2.1 VSIX](https://github.com/kevanwee/pmd-agents/releases/download/v1.2.1/pmd-agents-1.2.1.vsix) and [SHA-256 checksum](https://github.com/kevanwee/pmd-agents/releases/download/v1.2.1/pmd-agents-1.2.1.vsix.sha256). Compare the checksum with `Get-FileHash .\pmd-agents-1.2.1.vsix -Algorithm SHA256`.
2. In VS Code, run **Extensions: Install from VSIX**, select the download, then **Developer: Reload Window**. Node.js, npm and Python are not needed to install or run the VSIX.
3. Open **PMD Agents** in Explorer, then **Open guild**. Trust only workspaces you trust to run local extensions.
4. Press **Set up the artwork**. **The VSIX includes no game artwork**; the button downloads it to `~/.pmd-agents/assets`, or to the folder in `pmdAgents.assetPath`. Without a pack, session observation works but the animated scene is unavailable. To use a pack you already have, select its folder under **Connections → Choose asset pack**. The setup does not establish permission to use the downloaded material; see [Import artwork](#import-artwork).
5. Open your coding project's folder. Recent supported Codex/Claude records are observed locally by default. Keep the status bar visible until the PMD item's tooltip confirms the desktop widget follows this window. Minimize VS Code to show it; minimizing the widget dismisses it for that cycle.

For building from source, follow [Run locally](#run-locally). For missing art, connection issues, updates and removal, see the [setup guide](SETUP.md). Maintainers: use the [release checklist](RELEASING.md).

The original code uses a [proprietary use licence](../LICENSE): installation and personal use, including your own work, are allowed; redistribution requires permission, subject to the licence's exceptions. Third-party material has separate terms. A free download, attribution or an unofficial-project notice is not artwork clearance.

![PMD Agents showing Eevee battling a wild Pokémon, Riolu scouting and Ceruledge waiting for approval in Tiny Woods](screenshots/guild.png)

*Screenshots use explicitly simulated sessions. They demonstrate the UI and animations, not live provider coverage.*

## What the guild does

- **Lives in Explorer.** A compact guild opens in every trusted window using the installed VS Code profile. On local Windows x64, minimizing that window brings up its own always-on-top desktop widget.
- **Observes your existing workflow.** Keep using native Codex and Claude Code chats and VS Code terminals. PMD Agents is an observer, not a replacement chat client.
- **Uses authentic PMD animations.** Directional sheets, native frame durations, portraits and shadow anchors; no four-frame sprite assumptions.
- **Reconnects automatically.** Supported recent workspace chats join without Scan or Add. Windows that do not share a guild pause automatic attachment while their folders overlap, instead of silently claiming the same chat.
- **Is one guild for every window.** Every local VS Code window shows the same dungeon at the same moment, with the agents of all of them and the workspace of each. See [One guild for several windows](#one-guild-for-several-windows).
- **Shows who is busy by where they are.** Resting teammates stay at the base; working ones enter one of ten Red Rescue Team dungeons on a freshly generated floor, and leave by the stairs when their turn finishes.
- **Shows one scene everywhere.** The full guild and both widgets play the same scene from the extension: the same wild Pokémon, positions and fights, and the same agent on **Auto**. The agent you pick and the zoom belong to each view.
- **Finds anyone with one click.** Both widgets have a second screen under the view with a card for every agent. Click one to follow it, or leave **Auto** on: the camera goes to whoever needs you first, then to whoever acted last. An agent you picked is never left; others that need you turn red.
- **Brings helpers along.** A subagent follows its agent through the dungeon. A subagent that hooks or Claude Code's activity files report has its own card; otherwise a wild Pokémon stands in for it while the call is open.
- **Goes deeper.** After every 30 finished actions the team moves down a floor, and after five floors to another dungeon.
- **Makes terrain matter.** Swimmers cross water, Fire types cross lava, and Pokémon that float cross everything. The rest walk around, and every room can always be reached on foot.
- **Makes activity visible.** Wild Pokémon stand around each floor. An agent walks up to one and fights it with moves its species learns, drawn with Red Rescue Team's own effects. Editing goes through up to five ordinary moves; running a command charges up one of its three strongest. Attention stops a battle immediately.
- **Plays the game's music.** Each dungeon has its Red Rescue Team song, and moves, traps and stairs their effects. **Sound** has a switch and a volume for each; one view in one window plays, and Quiet silences it.
- **Rests like a guild.** Idle teammates sit, eat and look around before they fall asleep, using the poses their sprite has.
- **Keeps session identity stable.** Teammates joining or leaving does not reshuffle existing Pokémon. Extra sessions use additional clearings.
- **Shows its evidence.** An Activity journal lists observed events, timestamps and sources. Missing evidence becomes uncertainty, never invented success.
- **Lets you choose the team.** Attach ambiguous sessions, open the Pokémon storage system to pick any drawn species or form in National Dex order, link an agent to its terminal, or remove it from the guild without stopping it.
- **Stays local.** No hosted backend, additional model calls or paid infrastructure is needed for observation. Existing agent usage keeps its own costs and limits.

## Screenshots

![The desktop widget: Charmander exploring with a partner, Eevee waiting for approval on a red card, Squirtle and Eevee marked at the edge of the view; simulated sessions](screenshots/widget.png)

<table>
<tr>
<td width="50%"><img src="screenshots/activity.png" alt="Activity journal with simulated editing observations and a PMD portrait card" /></td>
<td width="50%"><img src="screenshots/credits.png" alt="Credits for the PMD fan project and individual artwork contributors" /></td>
</tr>
<tr><td>Observed activity, separated from animation.</td><td>Fan-project notice and individual credits.</td></tr>
</table>

## Pokémon storage system

Select a teammate, then press **Pokémon PC** in its portrait card (or **Browse the Pokémon PC** under the team list). The storage system shows every species in National Dex order, thirty to a box, laid out like the PC in the main-series games: the box with its icons on the right, the selected Pokémon's front sprite, number and types on the left, and a bar with **Guild team**, **Fetch all game sprites** and **Return**. **Guild team** swaps the left panel for your sessions and their current Pokémon; the box stays open, so you can pick a teammate, choose from the box, pick the next teammate and keep going until the whole team is dressed. Opening a Pokémon pops up its menu:

- **Choose** assigns it to the selected session. A species that is not in your local pack yet is imported first (**Import & choose**).
- **Forms** lists the shiny, female and alternate forms that SpriteCollab has drawn, each marked *In roster*, *Ready*, *Portrait only* or *Not drawn yet*. Ready forms can be chosen like any species; pointing at a shiny form shows the shiny front sprite.
- **Summary** shows the types, how many forms and animations are recorded, the primary sprite credit and a link to the exact source folder.

Arrow keys move the cursor, Page Up / Page Down change boxes, Enter opens the menu, Escape steps back one level, and the search field accepts a name or `#number`. **Guild view** switches to the alternative layout with PMD SpriteCollab portraits in the slots and the menu beside the box; the choice is remembered.

![The storage system open on Box 1 in the game view, with Charmander's forms listed and the shiny front sprite previewed; simulated demo](screenshots/storage.png)

![The same box in the guild view with PMD portraits; simulated demo](screenshots/storage-guild.png)

The catalog comes from SpriteCollab's own tracker at the pinned revision (1,025 species, about 4,000 drawn forms, about 3,200 with the Idle, Walk, Attack and Sleep sheets the guild needs). The game view's box icons come from the [Smogon / Pokémon Showdown sprite repository](https://github.com/smogon/sprites): one Gen 6/7 menu-sprite style for all 1,025 species (Generation VIII and IX icons are the Smogon community's in that style), drawn at their natural size times two so every Pokémon sits on the same scale, as in the games. Front sprites and shiny fronts come from the [PokeAPI sprites repository](https://github.com/PokeAPI/sprites) on a uniform 96 × 96 canvas, and types from [PokeAPI's CSV data](https://github.com/PokeAPI/pokeapi). All sources are pinned. They are fetched a box at a time as you browse, or all at once with **Fetch all game sprites** (3,075 files) or `npm run import:game`. PMD portraits and chosen sprite sets are fetched into your local pack with the original credit records and SHA-256 receipts, then validated for geometry, anchors and timing before they can be chosen. Nothing fetched is bundled or uploaded. The starter pack still comes from [`assets/roster.json`](../assets/roster.json) and the Python importer; both importers measure the same anchors from the same sheets. Substitute is a training prop, not a selectable agent. Existing packs keep working with Attack alone. To add the expanded combat sheets without replacing your roster or maps, run `npm run import:training -- --output "C:/path/to/your/pack"` from the source checkout, then reload VS Code. New imports include those sheets automatically when available.

Move colours follow the species' primary type for every type, from the pack's own record or PokeAPI's data. Forms without their own portrait borrow the nearest drawn one, which the summary says. The tracker's completion phase decides what counts as *Ready*; the importer still verifies every sheet, so a stale tracker entry fails honestly instead of producing a broken teammate.

![Charizard battling a wild Pokémon, Blastoise scouting and Venusaur waiting for attention; simulated demo](screenshots/kanto.png)

### Favorites

Every new teammate gets its own Pokémon. The guild reviews every agent it knows in this workspace and spawns the first **favorite** none of them has, top to bottom; once the favorites are all taken, it picks a random unused species from your pack. Another form of the same species, such as a shiny, counts as the same Pokémon. An agent keeps its Pokémon until you change it, even after closing and resuming its chat. When every species is taken, a new agent shares with the chat that got its Pokémon longest ago and is not on the team.

Add favorites from any Pokémon's menu in the storage system (**☆ Add to favorites**, or per form under **Forms**), then manage them under the **Favorites** tab: a grid of equal-size icons numbered by priority. Drag a tile (or press Alt+arrow keys) to reorder, and click it to switch its form or remove it. They are saved in the `pmdAgents.favorites` setting as Pokédex form ids (for example `appletun` or `pawmot-shiny`), so you can also edit or sync them like any setting. Favorites that are not in your pack yet are imported in the background from the pinned SpriteCollab revision, with the usual receipts.

## Persistent widget

The **PMD Agents** view lives in Explorer alongside your files. Drag its heading to
place it below Outline, or resize it like other sidebar views. VS Code remembers
your placement. **PMD Agents: Show Sidebar Widget** brings it back if hidden.
**Open guild** opens the full team, activity journal and Pokémon PC.

On **local Windows x64**, the desktop companion starts automatically. Minimize
VS Code and its guild appears above other apps; restore VS Code and it hides.
Minimize or close the widget to dismiss it for that minimize cycle. Restore it
from its tray icon, **Pop out**, or **PMD Agents: Show Desktop Widget**. You can
also pop it out while VS Code is open. Windows that share a guild show one pop-out
at a time: the first minimized window has it, and when that one is restored another
minimized window takes over. Closing a window closes its companion. Its position is remembered per
workspace. Its size is remembered for every VS Code window: it first opens at
**PMD Agents: Desktop Widget Width** × **Height** (460 × 440 by default), and once
you resize it, it opens at the size you left. Changing either setting goes back to
the settings and resizes an open widget. A size from a larger screen is cut to fit
the current one. The guild, the Explorer widget and the pop-out each remember their
own zoom, one level for the base and one for dungeons.
Friend Area/Quiet changes synchronize with the full guild. Once your asset pack is
set up, the window and tray icon are Appletun, fetched from the pinned SpriteCollab
revision into the pack with a receipt (never bundled).

Automatic window matching requires the PMD status-bar item to be visible once
after startup. Keep the status bar visible until the item's tooltip says the
widget follows this window; hiding it afterwards is fine. If it is hidden at
startup (for example in Zen Mode), manual pop-out still works. The companion
never guesses ownership from a folder or window title.

**PMD Agents: Waiting Notice** shows a Windows notification when an agent has waited
that many minutes for your approval or answer. It is off (0) by default. The time
counts from when you last used that VS Code window, and each request is announced
once. The notice gives the Pokémon, the client and the workspace, never text from
the chat. Click it to open the guild. Windows may hold it back during a full-screen
game or Do Not Disturb. Approvals are only known with the provider's hooks.

Set **PMD Agents: Desktop Widget** off to use only Explorer. The native companion
needs the Microsoft Edge WebView2 Runtime, normally already installed on Windows.
Other operating systems and remote extension hosts retain the Explorer widget;
the desktop companion is not supported there. Restricted/untrusted workspaces
keep the extension disabled. New VS Code profiles need the extension installed
in that profile too. Reload existing windows after installing an update.

## Run locally

Requires **Node.js 22+**, npm and **VS Code 1.109+**. Windows local is the tested environment; remote hosts are not yet verified. Packaging the desktop companion requires Windows x64, Python 3 and the .NET Framework compiler included with Windows; the build downloads a hash-pinned WebView2 SDK and includes its licence. Ordinary TypeScript builds remain cross-platform.

```powershell
git clone https://github.com/kevanwee/pmd-agents.git
cd pmd-agents
npm ci
npm run typecheck
npm test
npm run package
```

In VS Code:

1. Run **Extensions: Install from VSIX** and choose `artifacts/pmd-agents-1.2.1.vsix`.
2. Run **Developer: Reload Window**, then look for **PMD Agents** in Explorer. **Open guild** opens its full controls.
3. Press **Set up the artwork**, or choose a local pack under **Connections → Choose asset pack**.
4. Every discovered session spawns a Pokémon as it appears. **Connections → Auto-attach** controls this (and **Workspace auto-connect** the narrower, verified-workspace mode). If another window with a guild of its own shares the same folders, automatic attachment pauses and you choose the intended session manually.

The extension can observe sessions without artwork; the scene needs a complete local pack. It checks development `assets/local`, then `~/.pmd-agents/assets`, or the configured `pmdAgents.assetPath`.

### Import artwork

Source sheets and game maps are **not included in Git or the VSIX**. **Set up the artwork** in the guild, or `npm run import:assets` in a source checkout, downloads pinned SpriteCollab sheets, the 57 original Red Rescue Team Friend Areas, moves, dungeons, menus and sound from [pret/pmd-red](https://github.com/pret/pmd-red), and Pixelify Sans. It writes only the parts that the pack lacks. `--output` selects another pack, and `--redo dungeons` (or `moves`, `places`, `menus`, `sound`, `pokemon`) makes a part again after a change to its decoder. The decoders are in `src/rescue/` and need no other tools.

Everything is decoded from native data, including palette frames and durations. Source hashes, original credit records and file hashes stay in the pack's `manifest.json`. See [asset handling and credits](ATTRIBUTION.md).

16 Explorers of Sky Friend Areas from [pret/pmd-sky](https://github.com/pret/pmd-sky) are optional: `npm run import:sky` needs Python 3.10 to 3.13 with `python -m pip install skytemple-files "pillow<13"`. [skytemple-files](https://github.com/SkyTemple/skytemple-files) 1.8.5 does not work with Pillow 13.

The extension builds `dex.json` from the pinned tracker the first time the PC opens and imports chosen Pokémon itself. To prepare the catalog ahead of time, or refresh it after changing the pinned revision, run `npm run import:dex` (optionally with a pack directory). `npm run import:game` fetches every box icon, front and shiny sprite plus type data in one pass; the PC's **Fetch all game sprites** button does the same from inside VS Code.

### Menu artwork

The setup also writes the Red Rescue Team window frames, arrows, icons and font to the pack's
`ui` folder (`src/rescue/menuart.ts`). `src/assets.ts` checks the file list, the picture sizes and the font when
the pack loads, and `src/webview/theme.ts` hands them to `style.css`. Without them, or without a pack, the
same layout and colours use plain CSS frames. If the files are damaged, **Connections** says so and the plain
frames are used. Text is 12 or 24 pixels high, because the game's letters are 12 pixels high and stay sharp only
at whole multiples.

### Connect agents

| Source | What works today | Practical limit |
| --- | --- | --- |
| Codex native VS Code chat | Live transcript observation verified on 0.162.0-alpha.17.2; 0.153 and later 0.x releases are read; hook adapter available | Workspace auto-connect; native hook/approval coverage still needs validation |
| Claude native VS Code chat | Live 2.1.358 chat discovered and matched to its workspace; 2.1.77 and later 2.1.x releases are read | Subagents verified live on 2.1.358: start, activity, end and resume. Live approvals remain unverified |
| Claude CLI | Live turn start, activity and finish verified on standalone 2.1.77 and bundled 2.1.296 | Native chat UI, live approvals and child-agent lifecycle remain unverified |
| VS Code terminal | Open/close, shell command start/end and exit result verified | Without shell integration: terminal presence only |
| Other agent CLIs | Generic terminal activity | Internal reasoning, tools and children require an adapter |
| WSL, SSH, containers | Observer runs in the workspace extension host | Not tested; local Windows logs are not remote-host logs |

**Connections → Connect Codex / Connect Claude → Install hooks** shows the destination and writes the observer configuration for you. No copying or saving JSON is required. Unrelated settings are preserved, changed files are backed up, and **PMD Agents: Remove Provider Hooks** removes only this observer. Codex requires its own `/hooks` trust review. PMD Agents never grants provider approvals.

**Open chat** on a Claude Code agent brings up its conversation in VS Code; a subagent brings up the chat that started it. It uses the extension's [documented link](https://code.claude.com/docs/en/vs-code-settings), so VS Code may ask once whether PMD Agents may open it. Codex documents no such link, so its agents have **Open Codex panel**. The same goes for Claude sessions that did not start in VS Code.

Use **Manage guild** to link a terminal-launched agent to its terminal. Native panel chats should stay separate from unrelated terminals. Agents you attached yourself and their terminal links come back after a reload; after a restart a terminal with the same name is only suggested. Workspace auto mode reconnects qualifying chats after reload; exclusions, Pokémon choices and map choice are saved.

### Maps and movement

Choose the **Friend area** dropdown above the scene:

- **Transform Forest:** lossless 32-frame evolution stone, six native ticks (100 ms) per frame.
- **Thunder Meadow, Mt. Moonview, Decrepit Lab, Seafloor Cave, Volcanic Pit, Legendary Island, Healing Forest and Waterfall Lake:** original palette animation, including magma flows, water, lights and shimmer.
- **Mushroom Forest and Rainbow Peak:** original static scenery; these maps contain no palette or tile animation.
- **Every other Red Rescue Team Friend Area** (Bountiful Sea to Final Island, 57 in all), with native palette animation and, where the game has it, tile animation (Southern Island's surf, the Crater's vent, the Power Plant's generators).
- **Explorers of Sky:** Crystal Crossing and 15 more areas such as Guild Crossroads, Temple Steps and Magma Platform, when skytemple-files is installed.

Every map has six reachable training stations with safe dummy positions. The original eleven keep their authored movement zones; the others walk on the game's own collision layer (largest open region), or on authored zones for the six Explorers maps without one. Each map's floor and routes are built only when it is shown. Scenery updates independently of agent activity; Quiet and reduced motion freeze it.

Pokémon now find routes around obstacles across the clearing, rather than moving 14 pixels either side of a station. Active workers alternate training and exploration; readers scout and recent idle teammates wander before resting. **Walkable area** shows the floor boundaries and routes: measured from the artwork on the original eleven maps, and from native collision data on the rest. The **−** and **+** buttons on the map, or the mouse wheel, zoom in every view: a dungeon at 1, 1.5 or 2 screen pixels to one (it opens at 1.5), the base from the whole map to 1.75 times that. A zoomed base can be dragged. Quiet and reduced motion stop environment animation as well as Pokémon motion.

![Thunder Meadow with expanded ground, a tree-shaped obstacle and an exploration route; simulated sessions](screenshots/meadow-routes.png)

### Automatic connection and scope

Automatic discovery runs in the background; the Scan button is only a manual refresh. Supported files modified within 12 hours qualify. Older Codex creation-date folders are checked in batches, so resumed historical threads may take several scans to appear.

**Auto-attach** (default on) spawns a Pokémon for every discovered live session, including hook events that arrive without a window token. It is a convenience, not proof of which window owns a chat, and where windows do not share a guild it pauses while another one shares these folders. Turning it off releases only the sessions it attached; window-bound, workspace and manual membership stay. **Workspace auto** intentionally includes local chats matching this workspace. It does not prove which native editor window or external terminal owns each chat. A local heartbeat registry, containing hashed folder identities, detects overlapping windows and pauses automatic attachment for those folders unless the windows share a guild. Explicitly window-bound terminals/hooks still connect directly; unscoped hook events reconnect when the overlap clears. Candidate cards explain exclusions, observation failures, disabled automatic connection or window ambiguity. You can switch automatic attachment off or remove individual sessions, which stay excluded after reload.

### One guild for several windows

`pmdAgents.sharedGuild` (on by default) joins every local VS Code window that has the same version of the extension and the same artwork folder. Any other window, such as a remote one, keeps a guild of its own.

- **One window runs the guild and the others show it.** When it closes, another continues on the same floor with every agent and wild Pokémon in its place. After two seconds without a connection the views say that the guild is reconnecting.
- **An agent reported by two windows is one Pokémon.** Its card names the project folder it works in, or the workspace for a terminal. With a single workspace the line is left out.
- **A new agent takes a Pokémon that no agent in any window has**, including those of closed windows that may return. Changing a Pokémon, removing an agent, or choosing a Friend Area applies to every window.
- **Buttons act in the right window.** **Focus terminal**, **Open chat** and **Open panel** run in a window that reported the agent, and that window comes to the front.
- **Zoom, the followed agent, Quiet and open panels belong to each window.** Moving pictures are sent only to windows whose guild can be seen, and the dungeon pauses when none can.
- **When a window closes**, agents that only it reported are marked as not observed for ten seconds and then leave, so a reload keeps them.

The windows connect over this computer's loopback address, and both sides first prove that they know a secret kept in `~/.pmd-agents/instances`. Only agents' states and event categories are sent, never prompts, commands, file names or output.

**For other local programs:** while a shared guild runs, `pmd-agents/team.json` in the temporary folder says which agent is which Pokémon:

```json
{"version":1,"pid":12345,"pokemon":{"claude:4f0c…":"umbreon","terminal:9b1e…":"riolu"}}
```

The guild renews the file's time every ten seconds: ignore a file that is older than 30 seconds. `pid` is the process that wrote it. Do not look that process up: after a crash its number can belong to another program. The keys are hashed session ids, and the values are the pack's ids of Pokémon. The file is at most 16 KB, is replaced as a whole when the team changes, and is deleted when the last window closes. It has no names, folders or activity.

In **Activity**, use the source picker to switch between Codex, Claude and terminal journals. A terminal’s shell events are separate from a native chat’s events. Newly discovered chats become the default selection unless you have already chosen a teammate.

### Read the world

| Observed state | Pokémon behaviour |
| --- | --- |
| New prompt | Leaves the base and enters the dungeon |
| Working / thinking / responding | Explores from room to room |
| Reading / searching | Scouts one room and looks around |
| Editing | Battles a wild Pokémon with its ordinary moves |
| Running a command | Charges and battles with its strongest moves |
| Searching or opening the web | Uses a long-range move from a distance, or gazes up if it has none |
| Updating its plan or to-do list | Stops and nods over its plan |
| Working with a subagent | A partner arrives by the stairs and follows until the call ends |
| A tool reported an error | Steps on a trap and gets hurt; the label says “Tool reported an error” |
| Approval or input requested | Stands still where it is with `!` or `?` |
| Turn finished | Takes the stairs back to base, rests with idle poses, then sleeps |
| Turn failed | Faints, then wakes up at base with `!` |
| Turn interrupted | Warps back to base |
| Stale, paused or unavailable observation | Stays where it was, faded, with `…` |

Battles, wild Pokémon, floors and stairs are decoration. An agent that flinches in a battle was hit by a wild Pokémon; a reported error always shows the trap, and only a failed turn makes an agent faint. A wild Pokémon fainting never means the code works, and leaving by the stairs means “turn finished”, never “task succeeded”.

A trap means a tool result was marked as an error. That includes a command that exits with an error and a tool call you refused. Several errors arriving together share one trap. It says nothing about the turn as a whole.

Actions that finish in an instant still show their scene for 1.6 seconds, but labels and cards never wait for an animation. Codex runs most file reads and searches as commands, so its agents battle more than they scout; its edits, web searches, plan updates and subagents have their own scenes.

Errors, failed turns and Claude interruptions come from the local transcript, also when observer hooks are installed, so they need local chat observation switched on. While Codex hooks are active, edits, web searches and plan updates appear only if the hooks report them.

Claude Code writes an activity file for each subagent, so its subagents have their own card with or without hooks, also when they run in the background. A card closes when its subagent ends and returns when the subagent gets another message. The files show no approvals; those still need hooks. Without hooks, a Codex subagent is visible only through the call that started it.

A floor grows with the team: 56 × 36 tiles for one or two agents, 76 × 46 for up to five and 100 × 58 for more. The team keeps its floor until everyone has been back at base for 20 seconds; the next prompt then starts a new one. After 30 finished actions everyone moves a floor deeper, whoever is waiting for you included, and after five floors to another dungeon. The floor number counts actions seen, never progress. An agent without an event for half an hour, such as a dev server, no longer holds the floor. All views show the same floor and the same scene on it.

A pack without dungeons keeps the earlier scenes: agents train against Substitute in the Friend Area.

A change of activity lets the current move finish; a request for your attention stops it at once. Moves without a hit effect of their own show particles in the colour of the move’s type. Without move data, Pokémon use their attack sheets with particles in the colours of their primary type. Attacks, effects and hit reactions are decorative; they do not count tool calls, measure progress or imply successful work.

Quiet and reduced-motion settings stop movement while keeping status visible. “Turn finished” does not mean the requested software is correct or the whole task is complete. A generic command exiting zero is not automatically a test pass.

## How it works

```mermaid
flowchart LR
    H[Codex and Claude hooks] --> R[Authenticated local receiver]
    L[Versioned local transcript reader] --> S[Session and source manager]
    T[VS Code terminal events] --> S
    R --> S
    S --> C[State reducer]
    C --> J[Bounded activity journal]
    C --> V[VS Code webview]
    J --> V
    A[Separate local artwork pack] --> V
    V --> W[PMD canvas world and roster]
```

The host hashes provider identities and discards prompts, arguments, outputs and full paths before sending state to the view. Transcript readers inspect local record structure; raw chat text is neither retained in the journal nor uploaded.

```mermaid
flowchart TD
    E[Observed session] --> B{Verified window token?}
    B -- Yes --> G[Current-window guild]
    B -- No --> C{Auto mode, and a shared guild<br/>or one eligible window?}
    C -- Yes --> W[Workspace-scoped guild membership]
    C -- No --> U[Unassigned candidate]
    U --> A{User attaches session?}
    A -- Yes --> G
    A -- No --> U
    W --> P
    G --> P{Fresh evidence?}
    P -- Yes --> M[Animate observed activity]
    P -- No --> Q[Show uncertainty and stop movement]
    G --> X[Explicit session end]
    X --> F[Leave scene and retain recent history]
```

Hooks take priority over transcript replay. After hook silence, a newer live transcript event can recover observation; time alone never produces success. Tool activity is tracked concurrently, with duplicate and late-event protection. A linked terminal closing does not automatically end its provider session.

[ARCHITECTURE.md](../ARCHITECTURE.md) maps the modules, views, artwork pack and tests.

## Development and verification

```powershell
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:browser
npm run test:extension
npm run package
```

- Unit checks cover event ordering, attention, window membership, source recovery, bounded history, stable placement, transport, parsing, the PNG decoder, AnimData parsing, the Pokédex catalog and the main-series sprite and type data.
- The asset integrity, anchor-equivalence and import tests run when the ignored local pack exists; source-only CI reports them skipped. The anchor test confirms that the importer measures the anchors recorded in the pack for every local sheet.
- Browser checks require that pack and start a temporary preview server automatically. They verify motion, attention idle loops, clearings, journal contents, the storage system (boxes, forms menu, keyboard navigation, a chosen import) and narrow layouts.
- VS Code tests launch an isolated profile and exercise real shell integration. Set `PMD_VSCODE_EXECUTABLE` for another installation.
- `npm run preview` opens a browser demo at `http://127.0.0.1:5188`; it is not a live browser monitor.
- `npm run screenshots` regenerates the committed, labelled demo screenshots, and `npm run readme` draws the README's menus and buttons. `npm run record` stages simulated sessions and records the README animations and site clips into `artifacts/takes`; set `PMD_FFMPEG` if ffmpeg is not on the path. Real session screenshots, logs and probe exports stay in ignored `artifacts`.

The repository is public. Earlier private-repository Actions jobs were blocked by an account billing/spending restriction; current workflow status is shown by the Checks badge. No billing settings were changed.

The local build has **focused unit tests**, plus browser and VS Code integration checks. CI verifies source-only checks, not native provider coverage. See the dated [implementation evidence](IMPLEMENTATION.md) for exact versions and gaps.

See the [0.4.3 code review](REVIEW-2026-10-10.md) for findings and remaining reliability work.

## Roadmap

The [roadmap](ROADMAP.md) lists proposed improvements. Delivered so far, and still open:

- [x] Archive The Office and establish a separate PMD architecture
- [x] Real PMD scene, native animation metadata, portraits and credits
- [x] Terminal observation, Codex transcript observation and explicit attachment
- [x] Activity journal, stable placement, attention and terminal linking
- [ ] Live Claude native-chat and both providers' approval/subagent validation
- [x] Bounded historical-folder discovery for resumed Codex sessions
- [x] Substitute training and all nine Kanto starter stages
- [x] Workspace automatic reconnection, persistent exclusions and overlapping-window checks
- [x] Animated Transform Forest, expanded meadow navigation, map selection and zoom
- [x] Pokémon storage system: the full National Dex with forms, on-demand validated imports and credits
- [x] Main-series game view as the primary storage layout, with every box icon, front and shiny sprite and typed move colours
- [ ] Durable exact-window manual attachment restoration and process reconciliation
- [x] Native moves with the game's effects, chosen from each Pokémon's learnset, and idle poses
- [x] A dungeon that busy teammates explore, with terrain, wild Pokémon, a second screen and a camera that follows the action ([design](superpowers/specs/2026-12-28-living-dungeon-design.md))
- [x] Scenes for errors, subagents, to-do lists, web searches, failed and interrupted turns, and deeper floors
- [x] Music and sound effects from the game ([design](superpowers/specs/2026-12-28-music-and-sound-design.md))

The [full plan](PLAN.md) separates delivered work from future proposals. [Research](RESEARCH.md) records the predecessor review and archive receipt.

## Credits and licence

Built by **Kevan Wee**. Inspired by **Pablo De Lucca and the Pixel Agents contributors**; no Pixel Agents source code is copied in this implementation. [The Office](https://github.com/kevanwee/theoffice) is the archived predecessor.

Sprite/portrait records credit **CHUNSOFT, baronessfaron, Fearless-Quit, Top_Kec, JFain, 0palite, Emboarger, Emmuffin, Grimlin, G〜 and bwappi**, plus contributors recorded upstream as Discord IDs **199989579682414592** and **276175146304405514**, sourced through [PMD SpriteCollab](https://github.com/PMDCollab/SpriteCollab). Pokémon imported through the storage system carry their own contributors from the same credit records into the in-guild Credits view and the local manifest. The storage system's box icons come from the [Smogon / Pokémon Showdown sprite repository](https://github.com/smogon/sprites) (Gen 6/7 menu sprites; Generation VIII and IX icons by the Smogon community), and its front and shiny sprites from the [PokeAPI sprites repository](https://github.com/PokeAPI/sprites) (later generations by the Smogon Sprite Project), each at a pinned revision. All depict Nintendo, Creatures Inc. and GAME FREAK characters, and its type data comes from [PokeAPI](https://github.com/PokeAPI/pokeapi) (BSD-3-Clause); both stay in the local pack with receipts. Original game sprites and individual fan-art terms are distinguished in the pack; a repository-wide fan-art licence is not assumed to cover every asset. **Pixelify Sans Project Authors** provide the font under SIL OFL. Transform Forest and its stone frames credit **Toastypk**, with the **Pamtre Berry / Taliax** mirror and original source receipts retained locally. Thunder Meadow is a local game-map reference; its original ripper remains unresolved. Screenshots contain rendered third-party artwork and retain those attributions.

Original project code is **proprietary**, with permission to install, run and privately modify it; see [LICENSE](../LICENSE) and [NOTICE.md](../NOTICE.md). Redistribution requires permission, subject to the licence's exceptions. This repository does not grant rights to third-party artwork. Source sheets and game maps remain outside the repository and installable package; rendered artwork is present in the public screenshots.

**PMD Agents is an unofficial, non-commercial Pokémon Mystery Dungeon fan project.** It is not affiliated with, endorsed by or sponsored by Nintendo, Creatures Inc., GAME FREAK, The Pokémon Company or Spike Chunsoft. Pokémon and Pokémon Mystery Dungeon names, characters and game artwork belong to their respective owners.

### Workspace discovery

The installed extension activates in each trusted VS Code window and reads that window's current workspace folders. It is not tied to the repository used to build it. Folder additions/removals restart observation automatically. The empty guild and Connections show the current folder names and distinguish activity in other projects, disabled observation and overlapping windows. Use **Add project folder** when a chat works outside the open workspace, or open its project in its own window. Each window observes its own folders only, also when windows share a guild. Where they do not, shared-folder ambiguity pauses automatic attachment. New windows use the shared local asset pack. An installed update needs **Developer: Reload Window** before an already-running guild uses it. Until then, a window running an older version ignores hook events for web searches, plans and subagents.
