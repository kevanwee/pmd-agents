# Music and sound effects

Approved scope: the owner asked on 28 December 2026 for "sound effects like the pmd game" and then
to "work on the music ports". The decisions below were made while building and are open to review.

## What you hear

- Each dungeon plays its own Red Rescue Team theme, and each Friend Area the theme the game gives it.
  Explorers of Sky areas play the rescue team base theme, because their own music is not in the
  Red Rescue Team source.
- Moves use the sounds the game assigns to them and to their effects. Hits, faints, traps, stairs
  and warps have theirs. One short sound plays when an agent starts to need you.
- The agent the camera follows is heard at full volume. Others are quieter while they are on screen
  and silent when they are not.

## Rules

- **On by default**, at the owner's request (29 December 2026). Music and sound effects each have a switch and a volume. They are user
  settings, so one change applies to every window.
- One view plays at a time: the full guild when it is visible, then the desktop widget, then the
  Explorer widget. With several VS Code windows, the one used last plays.
- Quiet silences everything.
- Sound never says more than the picture does. No fanfare plays when a turn finishes, because
  finished does not mean successful.
- Game audio stays in the local pack with a receipt for every source file. It is never in Git or
  the VSIX.

## Approaches

1. **Port the game's synthesiser and play the original sequences** (chosen). The game stores music as
   note sequences with 0.8 MB of samples. A small TypeScript port of its sound engine plays them
   live. The import is about 1 MB, loops exactly as in the game and needs no new software.
2. Render each song to a compressed file while importing. Playback is simpler, but it needs an audio
   encoder on every user's machine, adds 25 to 40 MB, and needs loop points worked out per song.
3. Download recordings. There is no pinned, attributable source for them.

## Parts

- `src/assembly.ts` turns the pinned pret/pmd-red assembly into bytes and voice tables.
- `scripts/import-sound.ts` (`npm run import:sound`) writes `sound/sounds.json` into the pack.
- `src/m4a.ts` is the synthesiser: sequencer, envelopes, vibrato, sampled, square, wave and noise
  voices, and reverb. It has no browser code, so its tests run in Node.
- `src/sounds.ts` holds the data format, its validation and the choice of song.
- `src/webview/speaker.ts` schedules what the synthesiser renders through Web Audio.

Differences from the hardware: samples are mixed at 32,768 Hz instead of 18,157 Hz, and the limit of
five sampled notes at a time is not imitated, so long notes are not cut off.

Browsers keep a page silent until it is clicked. VS Code views therefore start with the first click
in them after a reload; the desktop widget starts by itself.
