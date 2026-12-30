# One guild for every VS Code window

Status: approved by the owner on 30 December 2026, with one change: a new agent never takes a Pokémon that is in use in another window.

Items marked **(call)** were settled while writing this document, and the owner approved them with it. Everything else in "Agreed behaviour" was chosen by the owner on 30 December 2026.

## Why

Every VS Code window runs a guild of its own. With several windows open, each shows other agents in another dungeon, and two windows on one folder stop adding agents by themselves. The owner wants to see "the exact same thing happening across all" windows, with each agent showing its workspace. The owner also runs many programs at once and does not want this to use many resources.

## Goals

1. Every window shows the same live dungeon: the same floor, fights and positions at the same moment.
2. The guild holds the agents of all open VS Code windows. Each shows its workspace.
3. An agent is the same Pokémon in every window.
4. Other local programs can learn which agent is which Pokémon from a small temporary file.
5. With several windows open, it uses no more processor time or memory than 1.1.0.

## Non-goals

- Agents whose folder is not open in any VS Code window. Discovery keeps its present scope.
- Sharing between computers, or with WSL, SSH and containers.
- Sharing between VS Code profiles or editions with different versions of the extension.
- Approving or answering for an agent.

## Anti-goals

The work has failed if any of these is true:

- Two windows show different things, or one is stuck on an old picture without saying so.
- Closing a window loses the guild, an agent or its Pokémon.
- The guild claims that an agent belongs to a window when only its folder is known.
- Something keeps running, or a file stays behind for good, after the last window closes.

## Constraints

- Only event categories cross between windows, as they already do between the extension and its views. Prompts, commands, file names and tool output never do.
- Nothing leaves the computer. The connection cannot be reached from the network, and other programs need a secret from the user's own folder.
- One window alone behaves as it does today.
- Quiet mode and reduced motion keep working.
- Windows is the tested system.

## Approaches considered

| Approach | Gains | Costs |
| --- | --- | --- |
| **One window hosts and the others show it (chosen)** | No extra program | Another window must take over when the host closes |
| A background program runs the dungeon | No takeover | 20 to 55 MB more memory at all times, and a program to start, update and stop |
| Each window calculates the same dungeon | Nothing to send | The windows drift apart, so it does not meet the first goal |

The owner chose the first because it uses the least.

Measured on the owner's PC on 30 December 2026, with 8 agents and about 13 wild Pokémon: running the dungeon takes 0.2% of one processor core, and writing and reading one stream about 0.05% and 100 KB a second. Drawing and the connection itself are not in these figures.

## Agreed behaviour

### What you see

    card:   [portrait]  Umbreon
                        Editing
                        pmd-agents

- Every card has the workspace as a line of its own. The full guild shows it in the team list and in the details of the chosen agent.
- **The workspace is the name of the project folder the agent works in.** A terminal shows the name of its window's workspace. Two different folders with the same name also show their parent folder **(call)**.
- With only one workspace in the guild, the line is left out, so one window looks as it does today **(call)**.
- Zoom, the agent you follow, open panels, and the size and place of the pop-out belong to each window.
- The Friend Area is part of the shared scene. Choosing another changes it in every window **(call)**. The first choice comes from the host.

### Who is in the guild

- Each window finds and attaches its own agents, as it does today, and reports them to the host.
- An agent reported by two windows is one Pokémon. This happens when both have its folder open.
- **Automatic attachment no longer pauses when windows overlap.** The pause exists so that no window claims another's chat. A shared guild makes no such claim: it shows the folder, not the window. This changes a rule in `AGENTS.md`, and that text changes with it. The pause stays wherever the guild is not shared.
- Removing an agent removes it in every window, and adding it by hand brings it back in every window **(call)**.
- When a window closes, the agents that only it reported stay for ten seconds, marked `…` as not observed, and then leave. Reloading a window therefore does not send its agents away and back **(call)**. Leaving says nothing about whether their work is done.

### Which Pokémon

- Only the host chooses for new agents, one after another: the first favourite nobody has, then a random unused species. "Nobody" means every agent in every open window, and every agent that may still return, also one from a window that is closed now. Other forms of the same species count as the same.
- For that, the choices of all windows are remembered together in VS Code's own storage, and handed to the next host. What each window remembers today is taken over once, so nobody changes.
- Only when every species in the artwork is taken may a new agent share one, as today.
- An agent keeps its Pokémon for good. If two agents from different windows already had the same species before this version, or while a window ran a guild of its own, both keep it **(call)**. If two windows remember different Pokémon for one agent, the one already in the guild stays.
- Changing a Pokémon in any window changes it in all. One that is added to the artwork in one window can be shown by all.

### Buttons that need the right window

- **Focus terminal**, **Open chat** and **Open panel** run in a window that reported the agent. If several did, the one linked to its terminal comes first, then the window you are in.
- That VS Code window should also come to the front. If VS Code offers no dependable way, the guild names the window to go to **(call)**.
- The notice for an agent that waits appears once, from one of those windows.

### Pop-out and sound

- Several minimised windows would now show the same guild several times, so there is **one pop-out at a time (call)**. The first minimised window shows it. When that window is restored, another minimised window shows it instead.
- One view in one window plays the sound, as today.

### Saving resources

- A window receives moving pictures only while one of its views can be seen.
- When no window shows the guild, the dungeon pauses. Agents' states are still followed.
- Quiet mode stops movement and sound in its own window only. When every visible view is quiet, the dungeon pauses too.

### When a window closes

- The host hands its last picture to the others. If it crashes, they use the copy that each window gets every two seconds.
- The new host continues on the same floor, with every agent and wild Pokémon where it stood. A move that was being played is dropped.
- Views keep the last picture until the new host sends one. After two seconds without a host they say that the guild is reconnecting.

### When a window cannot join

A window that is remote, uses another artwork folder or has another version of the extension runs its own guild as today. After an update it says: "Reload this window to join the shared guild."

### Setting

**Share one guild between windows** (`pmdAgents.sharedGuild`) is on by default **(call)**. Off gives that window its own guild, as in 1.1.0. That way of working has to exist for windows that cannot join, so the setting adds little.

### Temporary file

- `pmd-agents/team.json` in the user's temporary folder holds a version number, the host's process number, and each present agent's id with its Pokémon. It has no names, folders or activity.
- It is a few KB, and never more than 16 KB.
- The host rewrites it when the team changes. The last window deletes it when it closes. After a crash, the next window replaces it, and readers ignore a file whose process is gone.
- It only shares choices. The lasting memory stays in VS Code, so losing the file loses nothing.

## How it is built

- **Host:** the window that holds a Windows named pipe. Windows gives a name to one process only. The pipe only tells the others a port, and the guild itself runs over `127.0.0.1`: Windows can offer a named pipe to other computers through file sharing, and a loopback address cannot be reached from them. When the connection closes, each window tries to become the host. In a trial with four processes, another took over about 2 ms after the host was killed.
- **Secret:** both sides prove that they know a secret from the registry folder before anything else is sent. Neither sends the secret itself, so a program that takes the guild's name learns nothing.
- **From a window to the host:** its agents with their state, workspace and remembered Pokémon; whether a view is visible; and requests such as another Pokémon or Friend Area.
- **From the host to a window:** the team and the Pokémon; moving pictures, 20 a second, while a view is visible; and requests for that window, such as opening a chat.
- The moving picture is the `StageFrame` that a window already sends to its own views. `Playback` shows it without changes.
- Messages are checked and limited in size. A window that sends something invalid is disconnected.
- `Stage` and `Crew` gain a way to start from a picture instead of from the entrance.

## Checks

| What | How |
| --- | --- |
| Two windows show the same positions, fights and floor | Test with a host and two clients in one process |
| A window is reloaded | Test: its agents stay, marked as not observed, and continue afterwards |
| The host is closed, or killed | Test with separate processes: same floor, places within one tile, no agent lost |
| Overlapping folders, one agent reported twice, removing and adding | Tests of the merged team |
| Wrong secret, invalid or oversized message, other version | Tests |
| The temporary file is small, replaced after a crash and deleted at the end | Tests |
| Workspace on the cards, in the narrow widget too | Browser tests and pictures |
| Three real windows: joining, closing the host, opening a chat | On the owner's PC, asked first because it opens windows |
| Processor time and memory with three windows | Measured on the owner's PC against 1.1.0 |

## Left to the builder

File layout, message format, the exact wording of messages, where the workspace line sits in the full guild, and how many steps this is built in.

The draft pull request 46 moves the same dungeon code into a package. This is built on `main` first, and that draft is brought up to date afterwards **(call)**.
