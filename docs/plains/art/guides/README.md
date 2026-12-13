# Field guides

Each redrawn map's painted field is made over a guide drawn from its layout (`docs/plains/plans/map-layouts.md`,
"The art"): `node scripts/plains-field-guide.mjs <map>` draws `<map>.png` here at the field picture's real size, and
records its fingerprint in `guides.json`. `scripts/lib/plainsFieldGuide.test.mjs` fails when a layout changes and its
guide hasn't been drawn again, and when a painted field isn't its guide's size.

What a guide shows: the sky above the horizon (just above the fence the game draws), the ground in the area's colour,
the road in cream with a dark edge, each block (hedge, water, cliff, wall, rock, mesa) in its colour from the plan's
drawings, a purple ring where each gate stands and a yellow square where the signpost stands. Trees, the gates, the
signpost and the fence are drawn by the game on top, so the picture has none of them.

## Painting one

Gemini (Garden classic, through `~/agent-ops/agy-do.sh run`, one picture a call) paints over the guide with "keep
EXACTLY its composition", the way #925's Ruins fields lined up with the pictures they replaced, and to their finish
(`docs/plains/art/field-ruins-1.jpg`). It is given the guide on a canvas of an aspect it can paint (extra plain ground
below), and the canvas is cut back to the guide's own size: the test holds the picture to it.

### The Plains 2, The Long Meadow

> Paint a game field picture in exactly the style and finish of docs/plains/art/field-ruins-1.jpg: soft flat
> cartoon colours, thin dark outlines, broad horizontal bands of lighter and darker grass, little grass tufts and a
> few pebbles, a pale sky with soft clouds and low distant hills along the horizon. Keep the colours of
> docs/plains/art/field-plains-2.jpg: bright spring green grass, a cream sandy road, small blue and lilac flowers.
> Paint it over the guide <canvas> and keep EXACTLY its composition: the horizon where the light blue sky meets the
> green, the road exactly where the cream band runs from the left edge to the right edge, and a small pond exactly
> filling the blue oval, with a reedy rim and two or three lily pads inside the oval. Nothing in the guide may move,
> grow or shrink. The purple rings are where the game draws its gates: paint plain road under them, no rings. The
> yellow square is where the game draws a signpost: paint plain grass there, no square. Paint nothing that stands up
> off the ground (no trees, bushes, fences, posts, big rocks, buildings, people, animals) and no text: only flat
> things. Hills and a few far trees may stand behind the horizon only. Save it as a PNG at <out>, exactly as wide and
> tall as the guide.

### The Plains 3, Snail Hollow

> Paint a game field picture in exactly the style and finish of docs/plains/art/field-ruins-1.jpg: soft flat
> cartoon colours, thin dark outlines, broad horizontal bands of lighter and darker grass, little grass tufts and a
> few pebbles, a pale sky with soft clouds and low distant hills along the horizon. Keep the colours of
> docs/plains/art/field-plains-3.jpg: early autumn olive and yellow-green grass, a warm tan dirt road, small red and
> cream mushrooms. Paint it over the guide <canvas> and keep EXACTLY its composition: the horizon where the light blue
> sky meets the green, the road exactly where the cream band runs from the left edge to the right edge, the fork that
> leads down from its middle and stops in the open ground between the two dark green blocks, and a thick hedge bank
> exactly filling each dark green block: a dense mass of autumn hedge seen from above at the game's tilt, leafy, with
> a few orange and red leaves, a darker shadowed edge along its top and inner side, filling the block to the picture's
> edges. The open ground between the hedges is a sheltered hollow, a little darker and mossier. Nothing in the guide
> may move, grow or shrink. The purple rings are where the game draws its gates: paint plain road under them, no
> rings. The yellow square is where the game draws a signpost: paint plain grass there, no square. Paint nothing that
> stands up off the ground apart from the hedges (no trees, bushes, fences, posts, big rocks, buildings, people,
> animals) and no text. Hills and a few far trees may stand behind the horizon only. Save it as a PNG at <out>,
> exactly as wide and tall as the guide.
