# Installation and troubleshooting

Download the VSIX and matching checksum from
[GitHub Releases](https://github.com/kevanwee/pmd-agents/releases).
The README explains how to add the artwork.

## Requirements

The packaged desktop companion targets local Windows x64. Use VS Code 1.109 or
newer and the Microsoft Edge WebView2 Runtime. The sidebar implementation is
cross-platform, but macOS, Linux, Windows ARM, WSL, SSH and containers have not
passed release validation. No Node.js or Python installation is needed to run
the VSIX or to set up the artwork. Building the extension needs Node.js 22+, npm
and Windows tooling.

## First run and artwork

Install from VSIX and reload the window. PMD Agents reveals its Explorer widget
automatically in each trusted window without taking keyboard focus. **Set up the
artwork** there or in the full guild fetches a complete pack. To opt out,
set `pmdAgents.autoShowWidget` to `false`. If hidden,
run **PMD Agents: Show Sidebar Widget**. The full guild's Connections page lets
you choose a local pack directory containing `manifest.json`. Use an absolute
path. Development builds otherwise look in `assets/local`; installed builds
fall back to `~/.pmd-agents/assets`. The `pmdAgents.assetPath` setting overrides
both, so a stale configured path can hide an otherwise valid pack.

An empty installation can observe sessions but cannot draw the PMD scene. The
VSIX does not install artwork. Use only material for which you have permission
or another applicable legal basis. The setup records sources and
credits; those records are not permission. See [attribution](ATTRIBUTION.md).

For an existing compatible pack, choose its folder in Connections. After editing
`pmdAgents.assetPath` directly in Settings, reload the window. Keep the pack
outside the installed extension directory so upgrading the extension does not
replace it. Do not attach your pack, transcripts or full VS Code logs to issues.

### Upgrade an existing pack

Packs from earlier versions keep working. The **Team** tab of the guild names what such a pack lacks, for example
moves, dungeons, menus, wild Pokémon or sound, and **Add what is missing** fetches it. Before it changes
anything, it copies the pack's `manifest.json`, and any part that it makes again, into the pack's `backups` folder. To go
back, copy that folder's contents over the pack and reload the window.

- A VS Code notification shows the progress. Cancel stops it; the same button continues.
- Your own Pokémon, team and settings stay as they are. The twelve starting Pokémon get their newer
  animations; one you added earlier gets them when you remove it from the pack and choose it again.
- Other open windows show the new artwork after a reload.
- Explorers of Sky Friend Areas are optional and never named as missing, because their format needs
  another tool. From a source checkout with Python 3.10 to 3.13:
  `python -m pip install skytemple-files "pillow<13"`, then `npm run import:sky -- --output "C:/path/to/your/pack"`.
  For their music, run `npm run import:assets -- --redo sound --output "C:/path/to/your/pack"` afterwards.

From a source checkout, `npm run import:assets -- --output "C:/path/to/your/pack"` does the same as the button.

## Connections and privacy

Local transcript observation is **on by default** in trusted workspaces. It reads
recent supported Codex/Claude records to derive activity metadata. Prompts,
outputs and tool arguments are discarded before the view and activity journal;
they are not uploaded by PMD Agents. Session preferences persist locally.
Workspace matching is not proof of a native chat's window ownership. Windows that
share a guild show the folder an agent works in and make no such claim. Where they
do not share one, automatic attachment pauses while their folders overlap.

To opt out before using a workspace, set `pmdAgents.observeLocalChats` to `false`
in the profile's settings before enabling the extension. `autoConnect` and
`autoAttach` govern membership, not whether the transcript reader runs. Hooks
and terminal events are separate sources. Hook setup is optional, writes only
after its Install action, preserves unrelated configuration and makes backups.
The local receiver authenticates hook requests; it is not a hosted service.

Opening the PC or importing artwork can contact the pinned upstream GitHub
sources for catalogs, sprites, portraits and type data. Those hosts receive
normal download request metadata. Local observation makes no additional model
calls. Agent providers retain their own privacy terms and usage costs.

## Common problems

| Symptom | Check |
| --- | --- |
| Widget absent | Install in the current VS Code profile, trust the workspace, reload, then Show Sidebar Widget |
| Empty scene | Choose a complete pack; check `pmdAgents.assetPath` and the reported asset error |
| No agent appears | Open the chat's project folder; inspect Connections and Activity; check observer settings and, with `pmdAgents.sharedGuild` off, overlapping windows |
| Wrong chat expected | Workspace auto mode does not prove exact-window identity; use explicit attachments and exclusions |
| Claude status missing | Upgrade PMD. Claude Code 2.1.77 and later 2.1.x releases are read; another major or minor version is reported as unsupported until its format is checked |
| Attach button still shown | Read the reason on the card. Automatic connection retries after an overlap or registry problem clears. Deliberately removed sessions stay excluded until attached again |
| Desktop widget absent | Check local Windows x64, WebView2 Runtime and `pmdAgents.desktopWidget`; keep the status bar visible for initial owner binding; try Show Desktop Widget |
| Widget disappeared after minimizing it | Restore it from its tray menu, or restore and minimize its owning VS Code window |
| Old UI after update, or “Reload this window to join the shared guild” | Reload every already-open VS Code window |
| A window shows other agents than the rest | Check that `pmdAgents.sharedGuild` is on and that the window has the same extension version and asset pack. Remote windows and other VS Code profiles with another version keep a guild of their own |

The desktop helper is currently unsigned. Verify the release source and checksum;
do not disable system security protections to run an unexpected binary. A checksum
checks the downloaded bytes against the published value; it is not a publisher
signature or a legal clearance statement.

## Update, disable and uninstall

Install the newer VSIX in each desired profile, then reload each open window.
GitHub VSIX downloads do not provide a Marketplace auto-update channel. Keep your
pack and settings. To roll back, install a retained earlier official VSIX and
reload; settings compatibility across future versions is not guaranteed.

For sidebar-only use, turn off `pmdAgents.desktopWidget`. To stop the extension,
disable it in VS Code. Before uninstalling, run **PMD Agents: Remove Provider
Hooks** if you installed its hooks. Then uninstall through Extensions and reload
the window. Closing the extension's window stops its companion. Uninstalling does
not delete your separate pack or provider configuration backups. Remove those
manually only if you no longer need them; they may be shared by other profiles.
