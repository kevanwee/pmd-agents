# One guild for every VS Code window: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** All VS Code windows show one live guild that the first window runs, and another window continues it when that one closes.

**Architecture:** `Host` holds the merged team, the Pokémon, the expedition and the `Stage`. A window that hosts, or runs a guild of its own, has a `Host`; every other window shows the state and pictures it receives over a named pipe (`Link`). Views keep getting the `snapshot` and `stage` messages they get today.

**Tech Stack:** TypeScript, Node `net`, VS Code extension API, C# for the pop-out, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-30-shared-guild-design.md`

## Global Constraints

- No comments or docstrings in new code. Failing test first. `npm run check` exits 0 before the branch is finished.
- No new runtime dependency and no extra process.
- Only event categories, ids, workspace folder names and Pokémon cross between windows. No prompts, commands, paths or tool output.
- Moving pictures: 20 a second, only to windows with a visible view. Copy for a takeover: every 2 s. Reconnecting notice: after 2 s without a host. Agents of a closed window stay 10 s.
- `team.json`: at most 16 KB; version, host process and agent id with Pokémon only.
- Setting `pmdAgents.sharedGuild`, "Share one guild between windows", default on.
- Tests that open VS Code or pop-out windows run only after the owner agrees.
- Commits have no attribution lines.

## Review Focus

1. A window stops answering without closing (suspended or busy): the others say that the guild is reconnecting instead of showing an old picture. Task 4.
2. A guest that reads slowly: the host skips pictures for it and its memory does not grow. Task 4.
3. A Pokémon that only a guest has imported so far: the host loads it from the artwork folder and does not give the agent another one. Task 6.
4. The same agent seen by two windows with different counts of errors or tools: no trap or extra turn is played because the source changed. Task 2.
5. Two windows close within the same second: the last one still has every agent's Pokémon and the floor. Task 4.

---

### Task 1: Continue from a picture

**Files:** modify `src/crew.ts`, `src/clearing.ts`, `src/stage.ts`, `src/expedition.ts`; test `tests/continue.test.ts`.

**Interfaces produced:**

```ts
// expedition.ts
interface Journey {current?:ExpeditionState;previous?:string;over:number;finished:[string,number][];actions:number}
class Expedition {get journey():Journey; continue(journey:Journey):void}
// stage.ts
interface Picture {frame:StageFrame;seen:[string,Seen][]}
class Stage {get picture():Picture; resume(picture:Picture):Promise<void>}
// crew.ts
class Crew {resume(members:Member[],foes:Foe[]):void}
// clearing.ts
class Clearing {resume(scene:string,residents:(ResidentFrame)[]):void}
```

- [ ] Write the failing tests: after 200 steps a second `Stage` that resumes a JSON copy of `picture` and gets the same company shows the same `floor`, the same member ids and species (helpers too), the same foe ids, species and hits; every member and foe is within one tile (24 px); `at` does not go back; both keep moving for 200 more steps and fights happen; residents keep their slots and places. An error reported before the picture does not spring a trap again. `Expedition` continued from its journey reaches the next floor after the remaining actions, and does not start over.
- [ ] Run `npx tsx --test tests/continue.test.ts`; expected: fails, `resume` is not a function.
- [ ] Implement. `Stage.resume` loads the cast first, because helpers and wild Pokémon are not in `pack.sprites`; a floor that this pack does not know leaves the stage empty. A fainting foe goes on fainting; every other move is dropped.
- [ ] Run the test and `npm test`; expected: pass. Commit "Let a guild continue from a picture".

### Task 2: Merge the windows' agents

**Files:** create `src/roll.ts`; test `tests/roll.test.ts`.

**Interfaces produced:**

```ts
interface Place {key:string;name:string;parent:string}
interface Report {agents:Agent[];links:Record<string,string>;likelyLinks:Record<string,string>;evidence:Record<string,Evidence>;terminalNames:Record<string,string>;journal:Record<string,JournalEntry[]>;openChats:string[];places:Record<string,Place>}
interface Team extends Report {homes:Record<string,string[]>}
const STAYS=10000,TRUSTED=1000;
class Roll {constructor(now?:()=>number); report(window:string,report:Report):void; leave(window:string):void; carry(team:Report):void; team(removed:ReadonlySet<string>):Team}
function workspaceNames(places:Record<string,Place>,present:string[]):Record<string,string>
```

`homes` lists the open windows that report an agent, the one with its linked terminal first. `carry` seeds a new host with the last team: it counts as a closed window, but its agents are marked only after `TRUSTED`.

- [ ] Write the failing tests: one agent in two windows is one entry with two homes; the source stays the same window while it reports the agent as attached, whatever the counts of the other are; a hook source wins over a transcript; attached in one window is attached; removed ids and their helpers are not attached; a closed window's agents have connection `unavailable` for 10 s and are then gone; a window that comes back within that time replaces them; `carry` marks nobody during the first second; names are left out with one workspace, `app` and `site` with two, and `one/app` and `two/app` when two folders have the same name.
- [ ] Run, see it fail, implement, run, commit "Merge the agents of several windows".

### Task 3: Decide for the whole guild

**Files:** create `src/characters.ts`, `src/host.ts`; test `tests/host.test.ts`.

**Interfaces produced:**

```ts
class Characters {readonly chosen:Record<string,string>; constructor(memory:Memory); adopt(remembered:Record<string,string>):void; choose(id:string,species:string):void; keep():void}
interface WindowState {watching:boolean;still:boolean;minimized:number;inUse:boolean;name:string;canComeForward:boolean}
interface GuildState extends Team {windows:Record<string,WindowState>;popout?:string;scene:string;expedition?:ExpeditionState;stage?:StageFrame;assignments:Record<string,string>;removed:string[]}
interface Copy {state:GuildState;journey:Journey;picture?:Picture;characters:Record<string,string>}
type Request={type:'attach'|'detach'|'focus',id:string}|{type:'link',id:string,terminal:string}|{type:'character',id:string,species:string}|{type:'scene',id:string}|{type:'artwork'}
interface Order {to:string;request:Request;from:string}
class Host {
 constructor(options:{characters:Characters;favorites():string[];forms:SpeciesByForm;scene:string;now?:()=>number;random?:()=>number});
 open(stage:Stage,dungeons:string[]):void; continue(copy:Copy):Promise<void>;
 window(id:string,state:WindowState):void; report(id:string,report:Report):void; leave(id:string):void;
 ask(from:string,request:Request):Order[]; compose():GuildState; step(delta:number):StageFrame|undefined; copy():Copy;
 get watchers():string[]
}
```

- [ ] Write the failing tests:
  - A new agent in window B skips the favourite that window A's agent has, another form of it, and the one of a chat whose window is closed; terminals that ended free theirs.
  - `adopt` keeps what the guild already has, keeps two agents that share a species, and fills in the rest. `Characters` writes to `characters` in the given memory without dropping entries that another guild wrote there.
  - `detach` in B orders both homes to detach, and a window that reports the agent later does not bring it back; `attach` undoes it. `focus` goes to the terminal's window, else to the asking window if it is a home, else to the first home. `link` goes to the windows that know both.
  - `step` returns nothing while no window watches or all watching windows are still; one quiet window does not stop the others. `watchers` leaves out quiet windows.
  - `popout` is the window that was minimised first; when it is restored, the next one.
  - `continue(copy)` gives the same assignments, removed ids, Friend Area, floor and places.
- [ ] Run, see it fail, implement, run, commit "Run one guild for several windows".

### Task 4: Connect the windows

**Files:** create `src/link.ts`, `src/messages.ts`; tests `tests/messages.test.ts`, `tests/link.test.ts`, `tests/takeover.test.ts` with `tests/window.ts` as the separate process.

**Interfaces produced:**

```ts
// messages.ts
const LONGEST=2*1024*1024;
function parseReport(value:unknown):Report|undefined; function parseWindow(value:unknown):WindowState|undefined; function parseRequest(value:unknown):Request|undefined; function parseCharacters(value:unknown):Record<string,string>|undefined
// link.ts
function guildSecret(directory:string):Promise<string>
function guildAddress(secret:string,version:string,artwork:string):string
interface LinkEvents {host():void;guest():void;alone():void;silent(silent:boolean):void;fromHost(message:unknown):void;fromWindow(id:string,message:unknown):boolean;left(id:string):void}
class Link {constructor(address:string,secret:string,id:string,events:LinkEvents); role:'host'|'guest'|undefined; start():void; ask(message:unknown):void; tell(id:string,message:unknown,skippable?:boolean):void; everyone(message:unknown):void; close(farewell?:unknown):Promise<void>}
```

The address is a hash of the secret, the version and the artwork folder, so windows that cannot share never meet. Every message is one line of JSON. `fromWindow` returns false for an invalid message, and the sender is disconnected. `alone` fires when no attempt worked for 3 s; attempts go on every 4 s.

- [ ] Write the failing tests: messages keep known fields only (an extra `prompt` field on an agent does not pass) and refuse wrong types, 129 agents and unknown species ids; the secret is made once by 5 simultaneous callers; one of three links hosts; a wrong secret, a first message that is not a greeting, an invalid message and a line over the limit disconnect; other versions and artwork folders each get their own host; when the host closes, its farewell arrives and exactly one other hosts; a host that sends nothing for 4 s is reported as silent, and no longer once it speaks; a guest that does not read gets no more pictures once 1 MB waits, and gets the next one after it reads.
- [ ] `takeover.test.ts`: three processes, each with a `Host`, a `Link` and test artwork. Kill the host: one of the others hosts within 2 s, on the same floor, with members and foes within one tile of its last picture, all agents and the same Pokémon. Then close two at once: the last one still has them.
- [ ] Run, see it fail, implement, run, commit "Connect the windows and take over from a closed one".

### Task 5: The temporary file

**Files:** create `src/teamFile.ts`; test `tests/teamFile.test.ts`.

**Interfaces produced:** `class TeamFile {constructor(path:string,pid?:number); write(pokemon:Record<string,string>):Promise<void>; remove():Promise<void>}`. Content: `{"version":1,"pid":123,"pokemon":{"claude:…":"umbreon"}}`.

- [ ] Write the failing tests: the content is exactly that; an unchanged team is not written again; a file of a living other process is left alone and one of a dead process replaced; `remove` deletes only its own; 300 agents with the longest ids stay under 16 KB and the file is valid JSON.
- [ ] Run, see it fail, implement, run, commit "Share the Pokémon in a small temporary file".

### Task 6: Use it in the extension

**Files:** modify `src/extension.ts`, `src/autoconnect.ts`, `src/waiting.ts`, `src/connectionStatus.ts`, `src/native/PmdWidget.cs`, `package.json`; create `src/shared.ts` for the parts that need no VS Code; tests `tests/shared.test.ts`, `tests/autoconnect.test.ts`, `tests/waiting.test.ts`, `tests/connectionStatus.test.ts`, `tests/native-widget.cs`, `tests/extension.ts`.

**Interfaces produced:** `class SharedGuild` in `src/shared.ts` joins `Host`, `Link` and `TeamFile`: `report(report)`, `window(state)`, `ask(request)`, `state`, `connection:'host'|'guest'|'alone'|'reconnecting'`, `close()`, and the events `changed`, `picture(frame)`, `order(request,from)`, `learn(ids)`. `WorkspaceLease` records the version and has `outdated:boolean`. `WaitingNotices.due` takes `watching:(id:string)=>boolean`. `WidgetPolicy.Aside`.

- [ ] Write the failing tests: `SharedGuild` with two windows in one process shows equal pictures in both; a report with an unknown Pokémon waits for `learn` and keeps it; turning sharing off keeps the Pokémon; `outdated` is true beside a newer version only; a notice is due once, and not while a window with that agent is in use; the connection texts for `shared`; the policy hides a minimised widget that stands aside, and `show` still shows it.
- [ ] Implement. Terminals keep their id over a reload through their process number, as links already do. A shared window attaches from all its folders. Orders: `attach`, `detach`, `link` change `Sessions`; `focus` shows the terminal or chat and, if another window asked, brings this window forward with `vscode.openFolder` on its own folder in a new window, which selects the open one; without a folder the asking window names it.
- [ ] Extend `tests/extension.ts` for one shared window. Run `npm run check`; commit "Share one guild between windows".

### Task 7: Show the workspace

**Files:** modify `src/webview/app.ts`, `src/webview/cards.ts`, `src/webview/style.css`; tests `tests/browser.mjs`, `tests/widget.mjs`.

- [ ] Write the failing browser checks: with two workspaces every card has the folder name as its third line, nothing is cut off at 240 px and 360 px width, and its accessible name contains it; with one workspace the card is as high as before; the team list and the details show it; the terminal list of an agent has only terminals of its windows; "Reconnecting to the guild…" appears and goes; "Reload this window to join the shared guild." appears for an outdated window.
- [ ] Run `npm run test:browser` and `npm run test:widget`; see them fail, implement, run them and `npm run test:dungeon`, look at the pictures; commit "Show each agent's workspace".

### Task 8: Documents and proof

**Files:** modify `AGENTS.md`, `README.md`, `docs/TECHNICAL.md`, `docs/ROADMAP.md`, `docs/IMPLEMENTATION.md`.

- [ ] Change the pause rule in `AGENTS.md` as the spec says. Describe the guild, the setting, the temporary file and its format.
- [ ] `npm run check`, then measure three simulated windows against 1.1.0 (processor time and memory).
- [ ] Ask the owner, then run `test:native`, `test:extension` and the three-window check: joining, closing the host, opening a chat, one pop-out. Record what was seen.
- [ ] Review the whole branch against the spec and the Review Focus, fix what matters, open a pull request.
