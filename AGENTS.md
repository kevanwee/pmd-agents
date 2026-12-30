# Working on PMD Agents

Read `docs/PLAN.md`, `docs/RESEARCH.md`, `docs/ATTRIBUTION.md`, and `tasks/lessons.md` first.
Follow the coding rules in `CLAUDE.md`; `npm run check` must exit 0 before a task is finished.

- The owner authorized implementation on 9 October 2026. Build and validate usable increments; public publishing is separate. See docs/IMPLEMENTATION.md for actual status and remaining gaps.
- On 10 October 2026 the owner authorized pushing this project to GitHub with a proper README, curated demo screenshots and Mermaid diagrams, then continuing implementation. Keep that repository updated with completed, validated work.
- PMD Agents is a standalone public project. Keep it self-contained: no references to, imports from or integration plans for the owner's other sites. The archived The Office repository is its predecessor; do not modify it.
- Use actual PMD sheets and native animation metadata. Keep session status independent of animation.
- Do not invent provider APIs or report completion based on a timer. Show unsupported, uncertain, disconnected, and ambiguous bindings honestly.
- The owner authorized public visibility and automatic connection on 10 October 2026. Workspace auto mode is an explicitly labelled scope; directory equality never proves native-window ownership. Where windows do not share a guild, pause automatic attachment while they overlap; a shared guild shows an agent's folder and never claims which window owns its chat (approved 30 December 2026). Preserve direct window tokens and explicit attachments.
- Use local infrastructure, existing agent installations and authentication. No paid API or hosted service is needed for observation.
- Preserve third-party notices and per-asset provenance. A fan disclaimer does not license game rips. Do not apply a blanket code licence to artwork.
- Keep raw chat, tool arguments, credentials, terminal contents, debug exports, and runtime state out of Git.
- Record evidence and validation separately from proposals. No redundant confirmation steps.
- Never open, query or message a program other than VS Code and this project's own: it can be a game with an anti-cheat (owner, 30 December 2026). No process handles, paths, command lines or liveness checks by number, in the extension, the companion, scripts or tests. `tests/other-programs.test.ts` guards this.
