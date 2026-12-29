# Roadmap

Where PMD Agents could go after 1.0.0. The order is a proposal: the first group removes the most trouble for
the most people. Nothing here has a date, and an item can move or be dropped.

## First: easier to set up and more dependable

| Improvement | Why | Done when |
| --- | --- | --- |
| **Set up the artwork inside VS Code** | Setup takes Git, Node.js, Python and seven commands. It is the biggest hurdle for a new user. | One button downloads a full pack with progress, can be stopped and resumed, and needs no other tools. |
| **Offer missing artwork after an update** | New features need new artwork, and an old pack only shows a sentence about it. | The guild names what the pack lacks and adds it with one click, after a backup. |
| **Clean up after the pop-out** | Each pop-out has its own browser profile. One that is stopped abruptly leaves its folder behind, and these add up to gigabytes. | Leftover folders are removed at the next start, and those of running pop-outs are kept. |
| **Check approvals and subagents live** | They are tested with recorded and made-up sessions. Live approvals and subagents in the VS Code chats of both clients are not confirmed yet. | Both are seen working in both clients, with the versions written down. |
| **Remember manual choices** | An agent attached by hand, or linked to a terminal, is forgotten when the window reloads. | The same chat comes back attached, and an uncertain match is shown as uncertain. |

## Next: more useful while you work

- **Tell me when I am needed.** An optional Windows notification when an agent has waited for a while. Today
  there is a sound, the `!` and the red card.
- **Go to the exact chat.** Clicking an agent opens its client's panel. It should open that conversation as
  soon as Codex and Claude Code offer a way to do it.
- **A look back at the day.** A short summary for each agent from the activity journal: when it worked, how
  long it waited for you and which errors it met. No scores, and no guess at whether the work was good.
- **One guild for several windows.** An optional view with the agents of every open VS Code window that you
  choose to include.
- **More agents.** Other coding agents that write local activity records in a stable format.

## Later: more places

- **The pop-out on macOS and Linux.** The guild and the Explorer widget should mostly need testing there. The
  pop-out is a Windows program and needs a new one.
- **WSL, SSH and containers.** Agents there write their records on the other machine, so the reading has to
  happen there too.
- **Easier to see and hear.** Sharp text at 125% and 150% Windows scaling, larger text, and a spoken summary for
  screen readers.

## Later: more of the game

- **A mission board.** An agent's own to-do list shown as rescue jobs, with only the steps that it reported.
- **More dungeons.** The rest of the Red Rescue Team dungeons with their music, then Explorers of Sky.
- **Weather, items and Monster Houses.** Rare scenes for a long session, so that the tenth floor differs from
  the first.
- **A base of your own.** Give each project its own Friend Area and partner.

## Not planned

- Progress bars, levels or victories that suggest the work is done or correct. The game shows activity only.
- Approving or answering for you. PMD Agents watches, and you decide in the agent's own window.
- Uploading activity, accounts or paid services. Everything stays on your computer.
- Shipping the game's artwork, font or music with the extension.
