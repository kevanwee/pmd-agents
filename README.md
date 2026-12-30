# PMD Agents

PMD Agents is a VS Code extension that shows your Codex and Claude Code sessions as Pokémon. They rest at a base, walk into a mystery dungeon when you prompt them, and stop with a `!` when they need you.

![Five simulated agents leave their base for Tiny Woods. They explore and battle, then Eevee stops for approval and the camera goes to it](docs/screenshots/guild.gif)

[![Release](https://img.shields.io/github/v/release/kevanwee/pmd-agents?color=529b72)](https://github.com/kevanwee/pmd-agents/releases/latest)
[![Checks](https://github.com/kevanwee/pmd-agents/actions/workflows/ci.yml/badge.svg)](https://github.com/kevanwee/pmd-agents/actions/workflows/ci.yml)

<a href="#install"><img src="docs/screenshots/menus/button-install.png" height="40" alt="Install" /></a> <a href="#what-you-see"><img src="docs/screenshots/menus/button-see.png" height="40" alt="What you see" /></a> <a href="docs/TECHNICAL.md"><img src="docs/screenshots/menus/button-guide.png" height="40" alt="Technical guide" /></a> <a href="docs/ROADMAP.md"><img src="docs/screenshots/menus/button-roadmap.png" height="40" alt="Roadmap" /></a> <a href="docs/SETUP.md"><img src="docs/screenshots/menus/button-help.png" height="40" alt="Troubleshooting" /></a>

## What you see

<img src="docs/screenshots/menus/activity.png" width="800" alt="A menu in the game's style with a Pokémon for each thing an agent does. The row for an agent that needs approval or an answer is red. The same list follows as text" />

<details>
<summary>The same list as text</summary>

| Your agent | Its Pokémon |
| --- | --- |
| is thinking | explores from room to room |
| reads or searches files | scouts one room |
| edits | battles a wild Pokémon with moves it learns in the game |
| runs a command | battles with its strongest moves |
| works with a subagent | is followed by a partner |
| gets an error from a tool | steps on a trap |
| **needs approval or an answer** | **stops where it is with `!` or `?`** |
| finishes its turn | takes the stairs back to base |

</details>

Battles are decoration. Winning one never means that the code works, and "Turn finished" never means that the task is done.

## Keep an eye on them while you do something else

<img src="docs/screenshots/widget.gif" width="460" alt="The desktop widget. Each agent has a card, and the card of the one that needs approval turns red. Its frames and font are the game's" />

- **In the sidebar.** A small guild lives in Explorer in every trusted window.
- **On your desktop.** Minimize VS Code on Windows and the guild stays on top of your other apps.
- **One click to find anyone.** Click a card and the camera follows that agent. On **Auto** it goes to whoever needs you first.
- **The same in every window.** With several VS Code windows open, each shows the same live guild with the agents of all of them, and every card names its workspace. One window runs the guild; when you close it, another continues on the same floor.
- **It stays how you left it.** Zoom with the mouse wheel and resize the pop-out once. The next VS Code window opens the same way.

## Make the team yours

<table>
<tr><td><img src="docs/screenshots/menus/icon-storage.png" width="88" alt="Charizard" /></td><td><b>Pokémon storage</b><br />Pick any drawn Pokémon or form, and list favorites for new agents to spawn as.</td></tr>
<tr><td><img src="docs/screenshots/menus/icon-dungeons.png" width="88" alt="Dungeon stairs" /></td><td><b>Ten dungeons</b><br />Explore them with more than 800 wild Pokémon. Swimmers cross water, Fire types cross lava, and the rest walk around.</td></tr>
<tr><td><img src="docs/screenshots/menus/icon-areas.png" width="88" alt="Bulbasaur asleep" /></td><td><b>57 Friend Areas</b><br />Rest in any of them from Red Rescue Team.</td></tr>
<tr><td><img src="docs/screenshots/menus/icon-sound.png" width="88" alt="Jigglypuff" /></td><td><b>Music and sound</b><br />Hear the game's own music and effects. <b>Sound</b> has a switch and a volume for each.</td></tr>
</table>

The menus use the game's own frames, arrow cursor and font, read from your artwork.

![The storage system open on Box 1, with Charmander's forms listed](docs/screenshots/storage.png)

## Install

You need **Windows x64** and **VS Code 1.109** or newer.

### Let your agent do it

Paste this into Claude Code or Codex. It follows the [install guide](docs/INSTALL.md).

```text
Install PMD Agents for me. Follow the steps in https://raw.githubusercontent.com/kevanwee/pmd-agents/main/docs/INSTALL.md in order. Stop and tell me if one fails. When you are done, tell me what to do in VS Code.
```

### Or install it yourself

1. Download the `.vsix` file from the [latest release](https://github.com/kevanwee/pmd-agents/releases/latest).
2. In VS Code, run **Extensions: Install from VSIX**, choose the file, then run **Developer: Reload Window**.
3. Open **PMD Agents** in Explorer and press **Set up the artwork**. The first scenes appear after a minute or two; the rest follows in 10 to 15.
4. Open your project and start a Codex or Claude Code chat. Its Pokémon appears in **PMD Agents** in Explorer.

### About the artwork

The extension does not include any. The button fetches it from public fan archives to your own computer, and needs no other tools. You can stop it and continue later. After an update, the **Team** tab names anything your artwork lacks and adds it with one click.

The artwork belongs to its owners. The setup keeps every credit, but that is not a licence to use it.

## Is it private?

Yes. PMD Agents reads the local activity records that Codex and Claude Code already write. It keeps what kind of thing happened, and drops your prompts, outputs and file contents. It has no server and makes no model calls. Importing artwork downloads from GitHub. To turn the reading off, set `pmdAgents.observeLocalChats` to `false`.

## Good to know

- Only local Windows is tested. WSL, SSH, containers and other systems are not.
- Codex runs most file reads as commands, so its Pokémon battles more than it scouts.
- VS Code windows share one guild if they run on this computer with the same version of the extension and the same artwork. To give a window its own, turn off `pmdAgents.sharedGuild`. If two windows with their own guilds share a folder, automatic attachment pauses and you choose which one shows the chat.

The [technical guide](docs/TECHNICAL.md) covers how sessions are found, what each client supports, settings and development. The [roadmap](docs/ROADMAP.md) lists what could come next.

## Credits

Built by **Kevan Wee**, inspired by [Pixel Agents](https://github.com/pixel-agents-hq/pixel-agents) by Pablo De Lucca and contributors.

Sprites and portraits come from the artists of [PMD SpriteCollab](https://sprites.pmdcollab.org/), and game data from [pret/pmd-red](https://github.com/pret/pmd-red). The [full credits](docs/TECHNICAL.md#credits-and-licence) name everyone, and the guild's Credits tab lists the artist of each Pokémon you have met.

**This is an unofficial, non-commercial fan project.** It is not affiliated with or endorsed by Nintendo, Creatures Inc., GAME FREAK, The Pokémon Company or Spike Chunsoft. Pokémon and its characters and artwork belong to their owners. The animations above show simulated sessions.

The code is [proprietary](LICENSE): free to install and use, also for work, but not to redistribute.
