# Attribution and asset handling

This is a release plan and draft notice, not an asset clearance certificate. The implementation imports an ignored local artwork pack; game artwork is excluded from Git and the VSIX. Current findings and named contributors are in [IMPLEMENTATION.md](IMPLEMENTATION.md).

The owner requested GitHub publication with screenshots on 10 October 2026. Curated screenshots in `docs/screenshots` show labelled demo sessions and contain rendered third-party artwork; they retain the credits below. The pictures in `docs/screenshots/menus` are drawn from the menu frames, cursor, font and dungeon tiles of Red Rescue Team (pret/pmd-red) and from SpriteCollab sprites by CHUNSOFT, JFain (Jigglypuff), Emboarger (Charizard) and baronessfaron (Ceruledge). Source artwork files remain excluded. Private session screenshots and probe exports remain in ignored `artifacts`.

## Draft visible notice

> PMD Agents is a non-commercial Pokémon Mystery Dungeon fan project. It is not affiliated with, endorsed by, or sponsored by Nintendo, Creatures Inc., GAME FREAK, The Pokémon Company, or Spike Chunsoft. Pokémon and Pokémon Mystery Dungeon names, characters, and game artwork belong to their respective owners.

Place a short “Unofficial fan project · Credits” link in the panel's About area, with the full notice in Credits, README and extension listing. Do not interrupt normal agent use with a repeating disclaimer dialog.

## Credits to retain

| Material | Credit and release treatment |
| --- | --- |
| Inspiration and any imported Pixel Agents code | Pablo De Lucca and Pixel Agents contributors; link the repository. For code reuse, retain the complete upstream MIT notice and imported revision |
| Owner's previous work | Kevan Wee; identify The Office as predecessor |
| PMD SpriteCollab sprites and portraits | Name individual contributors from each selected sprite/portrait's credit records; link the exact source and [repository](https://github.com/PMDCollab/SpriteCollab). Record applicable licence/history at the pinned revision |
| SpriteCollab licence | Current repository publishes [CC BY-NC 4.0](https://github.com/PMDCollab/SpriteCollab/blob/master/LICENSE.md). Preserve attribution, licence link and modification notes. This does not license underlying Pokémon IP or unrelated map rips |
| Transform Forest, if imported | Original ripper **Toastypk**, [Spriters Resource listing](https://www.spriters-resource.com/game_boy_advance/pokemonmysterydungeonredrescueteam/asset/5395/), [Pamtre Berry mirror](https://pamtre-berry.neocities.org/articles/friendareas), game rights holders; retain the original source receipt |
| Thunder Meadow, if imported | Game title and rights holders, [Pamtre Berry mirror](https://pamtre-berry.neocities.org/articles/friendareas) source file and any supplied ripper credit; the original ripper is unverified, so complete the file-level record before release |
| Additional PMD maps/tiles/UI | Exact game, source file and page, ripper or artist, modifications and usage basis. Do not attribute all maps to SpriteCollab |
| Pixelify Sans, if bundled | Font authors and included SIL Open Font License; include the actual notice alongside the font |
| Libraries | Generate third-party notices from actual pinned dependencies, not a speculative list |

Do not credit weather providers, soundtrack sources, Mega symbol artists, or office furniture packs unless their material is actually used. Music is absent from the first release.

## Required asset manifest

Each file or inseparable asset group needs: stable asset ID; category; species/form/action or map name; source URL and revision; upstream file path; SHA-256; named contributors and credit-record source; licence and notice path; changes made; original dimensions; importer version; and a distribution status (`reviewed-for-bundle`, `local-reference-only`, `unresolved`). Record who made the distribution decision and its basis; the build checks completeness, not legal conclusions.

Game maps found on a wiki or rip archive are not automatically licensed for redistribution. The first map study can reference the user's existing local files. A public package includes only assets with a documented basis; unresolved originals remain in an excluded local pack. If necessary, commission/create compatible original environment artwork or provide a local import route. A local import route is not a claim that all uses are legally permitted.

Keep source code, fan sprites, game rips, fonts and other dependencies distinct in notices. The owner selected a proprietary installation/use licence for original code on 11 October 2026; see [LICENSE](../LICENSE). That licence grants no third-party artwork or trademark rights. Do not copy The Office's blanket MIT badge onto this package.

Acceptance: every bundled asset resolves to a provenance record; selected Pokémon expose their individual credits; release packaging rejects unresolved artwork; README and in-app Credits describe the same shipped material. Original/repacked/recoloured assets must be described accurately.


## Expanded local pack, 0.2.0

The catalog now includes Bulbasaur, Ivysaur, Venusaur, Charmander, Charmeleon, Charizard, Squirtle, Wartortle and Blastoise, alongside the original three. Substitute is imported from `sprite/0000/0001` at the same pinned revision; its records name CHUNSOFT and JFain. The original sheets are unchanged. Canvas projectile and impact particles are original code-generated visuals, not ripped move-effect sheets. Exact per-asset sources, contributor records and hashes remain in the local manifest; the in-guild Credits view includes the expanded roster and dummy. README lists all resolved contributor names and preserves the two upstream Discord-only identifiers.


## Storage-system imports, 0.4.0

The storage system fetches box portraits (`portrait/<form>/Normal.png`) and chosen sprite sets from the same pinned SpriteCollab revision as the starting Pokémon, into the ignored local pack only. Every fetched file gets a receipt (source URL, SHA-256, unmodified) in `manifest.json` or `dex/portraits.json`; sprite and portrait `credits.txt` records are stored under `sources/` and resolved through `spritebot_credits.txt` into the species entry, so the in-guild Credits view names each imported form's contributors. The catalog (`dex.json`) is derived from `tracker.json` and lists names, completion phases and primary credits; it contains no artwork. Fetched artwork remains excluded from Git and the VSIX, and no fetched file is redistributed. The storage view's frame, slots and menu are original CSS, not game UI rips.

Since 0.4.4 the game view's box icons come from the [Smogon / Pokémon Showdown sprite repository](https://github.com/smogon/sprites) at revision `bad55c7b7e7292f459366505460d41dcab08d4cd` (`src/minisprites/pokemon/gen6/`, indexed in `src/smogon-icons.json`): Gen 6/7 menu sprites for every species, with Generation VIII and IX icons drawn by the Smogon community in that style (files marked `-vsmogon`). One set keeps every box icon on the same canvas and scale; Generation VIII icons stopped at Calyrex, so later species previously showed resized front sprites. The repository publishes no licence; the icons are fan and game artwork kept in the local pack only, each with a receipt. Before 0.4.4 the box icons (`sprites/pokemon/versions/generation-viii/icons/`) came from PokeAPI. The front sprites (`sprites/pokemon/`) and shiny fronts (`sprites/pokemon/shiny/`) are main-series game artwork belonging to Nintendo, Creatures Inc. and GAME FREAK, obtained through the [PokeAPI sprites repository](https://github.com/PokeAPI/sprites) at revision `35fdbe9bdec8f519f882c3edc3c0185f08af4d86`; type data comes from [PokeAPI](https://github.com/PokeAPI/pokeapi) CSVs at `c80757193bd0889054e36f4209762360bdaa4b95` under BSD-3-Clause. Each fetched file is recorded in `game/receipts.json` with its source URL and SHA-256, marked `local-reference-only`; `game/types.json` records its revision and licence. The repository's availability of these rips is not treated as a redistribution licence: the files stay in the ignored local pack and the VSIX, and the wallpaper, type badges and bar are original CSS rather than captured game UI. Committed screenshots that show these sprites retain this attribution.

## Desktop widget icon, 0.5.3

The desktop companion's window and tray icon is the first front-facing Idle frame of Appletun (`sprite/0842/Idle-Anim.png`) at the pinned SpriteCollab revision, credited to **Emmuffin**. The extension fetches it into the local pack (`icons/appletun-idle.png`, receipt in `icons/receipts.json`, `local-reference-only`); it is never committed or bundled in the VSIX. Without a pack, the generic Windows icon remains.

## Animated scenery and public source, 0.3.0

The owner authorized public repository visibility on 10 October 2026. Source artwork remains excluded from Git and VSIX; curated demo screenshots remain attributed. Transform Forest imports the mirror's unmodified background and crops its 32-pose stone sheet, with source receipts. Original ripper: Toastypk. Mirror: [Pamtre Berry / Taliax](https://pamtre-berry.neocities.org/articles/friendareas). The mirror’s stone poses are JPEG-derived; the importer preserves that limitation and does not call them lossless. Playback at 120ms per pose is this project’s chosen timing because original timing was not supplied. Thunder Meadow breeze lines and navigation polygons are original implementation work, not ripped game weather or collision data.


## Native scenery, 0.4.5

Original Red Rescue Team map data is obtained from pret/pmd-red at
`013475aa04f5be3191e5527c186d9bfceae7cae0`, under `data/map_bg/`. Per-map receipts
record each BPC, BMA and BPL URL and SHA-256; the pack manifest also hashes every
derived PNG and receipt. Rendering expands RGB555 and extracts transparent
palette-bank strips without invented environmental effects. Original game art
retains its owners' rights; these files are `local-reference-only`, excluded from
Git and the VSIX. The decompilation source's availability is not an artwork licence.
The independent importer uses the documented binary layout and playback behavior.
The previous Pamtre/JPEG scenery is no longer used by newly imported packs.


## Native moves, 1.0.0

Move effects, move data and learnsets are obtained from pret/pmd-red at
`013475aa04f5be3191e5527c186d9bfceae7cae0`: effect sprites, frames and palettes under
`data/effects/`, `src/data/effects/` and `graphics/ax/pal/`, the effect and move tables in
`src/effect_data.c`, and the move, Pokémon and learnset records under `data/`.
Type data comes from the PokeAPI CSVs already listed above. Species with fewer than eight attacks in the
game's learnsets, and all later species, are completed from `pokemon_moves.csv`, `moves.csv` and
`pokemon.csv` in the same pinned PokeAPI data (BSD-3-Clause). The importer composes
each effect into a PNG strip with its native palette and frame durations, cut to a
192 × 192 window around its attachment point. Full-screen background effects are
not imported. The pack manifest records the source URL and SHA-256 of every input.
Original game art retains its owners' rights; these files are
`local-reference-only`, excluded from Git and the VSIX. They replace the original
code-generated particles only when the pack contains them.


## Dungeons, 1.0.0

Dungeon artwork and data come from the same pinned pret/pmd-red revision: tilesets, palettes
and palette loops in `data/dungeon_sbin.s`, stairs and the trap in `data/dungeon/trappat.inc`, wild Pokémon
lists in `data/dungeon/<name>/pokemon_found.json` and movement types in
`data/monster/monster_data.json`. The importer composes each tileset into one sheet of
24 × 24 tiles, with animated tiles sampled from the native palette loops. Levitate data for
newer Pokémon comes from `pokemon_abilities.csv` in the pinned PokeAPI data (BSD-3-Clause).
Pokémon that no chosen dungeon lists are placed by type, using `pokemon_species.csv`,
`pokemon_types.csv` and `types.csv` from the same PokeAPI data.
Wild Pokémon sprites come from the pinned SpriteCollab revision. Each species has a file in the
pack's `wild` folder with its artists, source URLs and SHA-256 values. The in-guild Credits view
names those met since the window opened.

Floor layouts are original code, not game maps. All imported files are
`local-reference-only`, carry a source URL and SHA-256 in the pack manifest, and stay out of
Git and the VSIX. The repository holds only dungeon names, tileset numbers and pool types.

## Menus and font, 1.0.0

The window frames, arrows, selection corners, small icons and font come from `data/system_sbin.s` at the same
pinned pret/pmd-red revision. The importer writes the pictures as PNG files with their native colours and the
letters as a TrueType file, all in the pack's `ui` folder. Its ellipsis is the game's full stop drawn three
times. The files are `local-reference-only`, carry a source URL and SHA-256 in the pack manifest, and stay out
of Git and the VSIX.

The repository holds the layout, the colour values and the plain CSS frames used when a pack has no menu
artwork. Letters and signs that the game font lacks are drawn with Pixelify Sans (SIL Open Font License).

## Music and sound effects, 1.0.0

Sequences, voice tables and samples come from the same pinned pret/pmd-red revision (`sound/`),
and the effect and move numbers from its move and effect tables. The game credits Arata Iiyoshi
and Atsuhiro Ishizuna for music, Misaki Okibe for sound effects and Kojiro Nakashima as sound director.
The music belongs to its owners. The importer writes them to the pack's `sound` folder with source URLs and SHA-256 values.
`src/m4a.ts` is an original synthesiser that plays those sequences; no recording is
shipped with the extension. All of it is `local-reference-only` and stays out of Git and the VSIX. The
repository holds only which song belongs to which dungeon and the numbers of eight cues.

By the owner's decision of 29 December 2026, two things are published outside the extension:

- `docs/site/pmd/` holds a small set of game artwork and SpriteCollab Pokémon for the site. Its
  [credits](site/pmd/CREDITS.md) name the source and artists of each.
- `docs/site/tour.mp4` has ten seconds of "Rescue Team Base" from Red Rescue Team, by the composers above.

## Windows companion dependency

The Windows VSIX includes the Core/WinForms assemblies and x64 loader from
[Microsoft.Web.WebView2 1.0.4258.31](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.4258.31).
The original Microsoft licence ships as `native/WebView2-LICENSE.txt`. The build
verifies NuGet package SHA-256
`56f7f4b8bf9aee4b8efefbbdd4f67d5f74ebd1b100ed0806da71bf76af481aa9`.
The installed Evergreen Runtime is used separately. No third-party game artwork
is included with this dependency or with the companion executable.
