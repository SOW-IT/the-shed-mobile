# Sounds

The World's music (`music/`) and effects (`effects/`) are original works made
for The Shed: every note composed and every sound synthesised in code by
`scripts/render-sounds.mjs` (scores in `scripts/sounds/`). No samples or
recordings are used and nothing is downloaded. Rebuild them with
`node scripts/render-sounds.mjs [name…]` (needs ffmpeg); the same score always
renders the same file.

`effects/lengths.json` is written by the same script: each effect's length in
ms, which the app's limit of effects at once counts by.

Anything added here from outside must be CC0, with its source and licence
recorded in this file.

`test-beep.wav` (the native check screen) and the party games' sounds
(`assets/games/guess/`) came before and aren't made by the script. Beat's
steady click (`assets/games/beat/click.m4a`) is made by
`node scripts/beat-charts.mjs --click`, which also reads the songs' scores for
Beat's notes: run it again after changing one of them.
