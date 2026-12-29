# Roadmap

Where PMD Agents could go after 1.0.0. The order is a proposal: the first group removes the most trouble for
the most people. Nothing here has a date, and an item can move or be dropped.

## First: easier to set up and more dependable

| Improvement | Why | Done when |
| --- | --- | --- |
| **Check approvals and subagents live** | Subagents are confirmed live in a Claude Code 2.1.358 chat in VS Code. Approvals in both clients, and subagents in Codex, are not confirmed yet. | Both are seen working in both clients, with the versions written down. |

Done since this list was written:

- **Set up the artwork inside VS Code.** One button downloads a complete pack with progress, can be stopped and
  continued, and needs no other tools.
- **Offer missing artwork after an update.** The **Team** tab names what the pack lacks and adds it after a backup.
- **Clean up after the pop-out.** Folders left by a pop-out that was stopped abruptly are removed when the next
  VS Code window opens. Those of running pop-outs are kept.
- **Remember manual choices.** An agent attached by hand comes back after a reload, and so does its terminal
  link. After a restart a terminal with the same name is offered as a possible match, not linked.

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
