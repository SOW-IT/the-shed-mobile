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

### The Plains, on curves (1 Jan 2027)

`<canvas>` is the guide without its gate rings and signpost square, on a 16 by 9 canvas with the hedge's green below. Keep
the painting to the guide by drawing the layout's shapes over it, and repaint or move the shape when an edge is more
than 0.3 units off. What stuck out of its shape (the windmill, the giant shell) was cut out, made smaller, pasted back
roughly in the right place, and given to a second call to blend: asking for "smaller" in words did nothing.

#### The Plains 1, The Meadow

> Look at <canvas> and the reference picture(s) first. Use Garden classic image generation (the image edit tool, with the canvas as the base picture), one picture. Save the picture exactly as the tool gives it as <out> (copy the file, do not resize, crop or redraw it with code). Do not edit any other file. Do not use scripts to draw.
>
> The prompt for the picture:
> Paint over this flat guide and turn it into a finished game field for a cute 2D hunting game, seen from above at a tilt. It is a tracing job: keep EXACTLY its composition. Every border between two colours in the guide must be in the same place in the painting, to the pixel. Nothing may move, grow, shrink, straighten or be added to the silhouette.
> Style: soft hand-painted storybook cartoon, clean shapes with thin dark green outlines, gentle shading, like docs/plains/art/field-plains-1.jpg but richer and more natural: no stripes or ruled bands across the grass, instead soft irregular patches of lighter and darker grass that follow the curves of the land.
> What each colour in the guide is:
> - pale blue strip along the top: a light sky with soft clouds and low distant green hills, ending at the same straight horizon line.
> - light green: bright spring meadow grass, the open ground.
> - cream band: a worn sandy farm road with soft grassy edges and faint cart ruts.
> - dark green: thick, tall hedge banks, a solid mass of rounded leafy bushes packed together with no gaps, clearly raised above the meadow, lit from the upper left, with a darker shaded foot along the edge that faces the meadow. The leafy edge follows the dark line exactly. In the middle of the big dark green shape that comes in from the left, well inside it and surrounded by bushes, stands a small old farm windmill with a round cream tower, a red cap and four wooden sails, and a tiny red-roofed cottage beside it. Both fit wholly inside that dark green shape.
> - blue oval: a deep spring pond, clearly water, with a stony and reedy rim, a few lily pads and two or three cattail clumps on its far side, all inside the blue shape.
> Flat on the ground, only where the guide is light green, never on the road: drifts of pink and red poppies near the top left, buttercups and daisies near the bottom right, clover patches, a few small flat pebbles, short grass tufts, a small damp mossy patch beside the pond.
> Keep the light green ground calm and open: flowers and details are small and in drifts at the sides, the middle is plain grass, since characters stand on it. Apart from the dark green and the pond, nothing stands up off the ground: no single trees, bushes, fences, posts, big rocks, buildings, people, animals or signs on the light green ground or the road, because the game draws its own. No text, no border, no frame, no rings.
> The bottom of the picture is filler: carry whatever is above it on down.

#### The Plains 2, The Long Meadow

> Look at <canvas> and the reference picture(s) first. Use Garden classic image generation (the image edit tool, with the canvas as the base picture), one picture. Save the picture exactly as the tool gives it as <out> (copy the file, do not resize, crop or redraw it with code). Do not edit any other file. Do not use scripts to draw.
>
> The prompt for the picture:
> Paint over this flat guide and turn it into a finished game field for a cute 2D hunting game, seen from above at a tilt. It is a tracing job: keep EXACTLY its composition. Every border between two colours in the guide must be in the same place in the painting, to the pixel. Nothing may move, grow, shrink, straighten or be added to the silhouette.
> Style: soft hand-painted storybook cartoon, clean shapes with thin dark green outlines, gentle shading, like <the finished field of The Plains 1> (the finished field of the map next door: same brush, same grass, same bushes; copy its look and not its layout) but richer and more natural: no stripes or ruled bands across the grass, instead soft irregular patches of lighter and darker grass that follow the curves of the land.
> What each colour in the guide is:
> - pale blue strip along the top: a light sky with soft clouds and low distant blue-green hills, ending at the same straight horizon line.
> - light green: bright spring meadow grass, the open ground.
> - cream band: a worn sandy road with soft grassy edges.
> - dark green: thick, tall hedge banks. EVERY part of the dark green is filled from edge to edge with rounded leafy bushes packed together, right up to the horizon line, the corners and the bottom of the picture: no grass, no sky and no gaps inside it, and the bushes never rise above the horizon line. The large dark green shape at the top right of the middle is one unbroken mass of bushes, and so is the whole dark bottom of the picture. A few white blossoms, clearly raised above the meadow, lit from the upper left, with a darker shaded foot along the edge that faces the meadow. The leafy edge follows the dark line exactly.
> - strong blue shape: a deep willow pond, clearly deep water, with a low stony and reedy rim, lily pads with pink flowers, cattails along its lower side. The pond ends at its lower edge: below it is hedge.
> - narrow pale blue band across the road: it comes out from under the hedge and ends in the pond. A very shallow trickling brook you can walk through, only ankle deep: nearly clear water over sand and pebbles, no dark outline, with a wide sandy ford and a few flat stepping stones where the road crosses it.
> Flat on the ground, only where the guide is light green, never on the road: a drift of small blue and lilac flowers near the top left, pink clover at the bottom left, buttercups at the bottom right, a few daisies in the top right nook, short grass tufts, a few small flat pebbles.
> Keep the light green ground calm and open: flowers and details are small and in drifts at the sides, the middle is plain grass, since characters stand on it. Apart from the dark green and the deep pond, nothing stands up off the ground: no single trees, bushes, fences, posts, big rocks, buildings, people, animals or signs on the light green ground or the road, because the game draws its own. No text, no border, no frame, no rings.
> The bottom of the picture is filler: carry whatever is above it on down.

#### The Plains 3, Snail Hollow

> Look at <canvas> and the reference picture(s) first. Use Garden classic image generation (the image edit tool, with the canvas as the base picture), one picture. Save the picture exactly as the tool gives it as <out> (copy the file, do not resize, crop or redraw it with code). Do not edit any other file. Do not use scripts to draw.
>
> The prompt for the picture:
> Paint over this flat guide and turn it into a finished game field for a cute 2D hunting game, seen from above at a tilt. It is a tracing job: keep EXACTLY its composition. Every border between two colours in the guide must be in the same place in the painting, to the pixel. Nothing may move, grow, shrink, straighten or be added to the silhouette.
> Style: soft hand-painted storybook cartoon, clean shapes with thin dark green outlines, gentle shading, like docs/plains/art/field-plains-3.jpg but richer and more natural: no stripes or ruled bands across the grass, instead soft irregular patches of lighter and darker grass that follow the curves of the land.
> What each colour in the guide is:
> - pale blue strip along the top: a soft late afternoon sky with low distant hazy hills, ending at the same straight horizon line.
> - light green: early autumn olive and golden green grass, the open ground. The big round hollow in the lower half is a little darker, mossier and damper than the ground along the top.
> - cream band: a warm tan dirt road with soft edges, and its fork that bends down into the hollow and fades out there.
> - dark green: thick, tall autumn hedge banks, a solid mass of rounded leafy bushes packed together with no gaps, olive green with clusters of orange, red and gold leaves, clearly raised above the ground, lit from the upper left, with a darker shaded foot along the edge that faces the ground. The leafy edge follows the dark line exactly.
> - grey oval: one enormous ancient empty snail shell lying on its side, filling the whole grey oval from edge to edge, a big spiral of weathered cream and brown stripes, with moss and small ferns growing on it and a dark shaded foot. It is the landmark of the place and as solid as a boulder.
> Flat on the ground, only where the guide is light green, never on the road: faint shiny silvery snail trails curling through the hollow, rings of tiny red and cream mushrooms close to the hedges, scattered fallen leaves, damp mossy patches, short grass tufts, a few small flat pebbles.
> Keep the light green ground calm and open: flowers and details are small and in drifts at the sides, the middle is plain grass, since characters stand on it. Apart from the dark green and the giant shell, nothing stands up off the ground: no single trees, bushes, fences, posts, big rocks, buildings, people, animals or signs on the light green ground or the road, because the game draws its own. No text, no border, no frame, no rings.
> The bottom of the picture is filler: carry whatever is above it on down.

#### The blend

> Edit this picture and change only what is listed. Everything else, above all every hedge edge, the road, the pond, the
> horizon, the colours and the framing, stays exactly as it is, in the same place to the pixel. This picture has a rough
> cut-and-paste in it. Blend it in and change nothing else: remove the straight seams, doubled lines and flat patches
> round <the thing>. <The thing> stays exactly as small and as low as it is now.

### The Forest, on curves (1 Jan 2027)

As The Plains above, with the thicket's green below the guide. Two landmarks were too tall for their shapes in the first
paintings: the toadstools were cut out, made smaller and blended in, and the Great Tree was cut out of a first painting,
made to fit and pasted into the guide itself, so the next painting kept it where it was.

#### The Forest 1, Three Clearings

> Look at <canvas> and the reference picture(s) first. Use Garden classic image generation (the image edit tool, with the canvas as the base picture), one picture. Save the picture exactly as the tool gives it as <out> (copy the file, do not resize, crop or redraw it with code). Do not edit any other file. Do not use scripts to draw.
>
> The prompt for the picture:
> Paint over this flat guide and turn it into a finished game field for a cute 2D hunting game, seen from above at a tilt. It is a tracing job: keep EXACTLY its composition. Every border between two colours in the guide must be in the same place in the painting, to the pixel. Nothing may move, grow, shrink, straighten or be added to the silhouette.
> Style: soft hand-painted storybook cartoon, clean shapes with thin dark green outlines, gentle shading, like <the finished field of The Plains 2> (a finished field of another area: copy its brush and finish, not its layout or its spring colours) but richer and more natural: no stripes or ruled bands across the grass, instead soft irregular patches of lighter and darker grass that follow the curves of the land.
> What each colour in the guide is:
> - pale blue strip along the top: a pale misty woodland sky with faint rows of distant fir trees, ending at the same straight horizon line.
> - light green: the open ground of three forest clearings, soft cool mid green moss and grass, a little darker and bluer than a meadow.
> - cream band: a worn earthen forest path, warm tan, with soft mossy edges.
> - dark green: thick, dark old-forest thicket: a solid mass of rounded leafy bushes, ferns and the crowns of small firs packed together with no gaps, clearly raised above the ground, lit from the upper left, with a few mossy tree trunks and roots showing in the darker shaded foot along the edge that faces the clearing. EVERY part of the dark green is filled from edge to edge, right up to the horizon line, the corners and the bottom of the picture: no grass, no sky and no gaps inside it, and nothing rises above the horizon line. The leafy edge follows the dark line exactly.
> - brown shape in the middle: one enormous ancient fallen log, lying on its side, filling the whole brown shape from end to end: rough brown bark, thick green moss and small ferns on its back, orange shelf fungus, and the round open hollow end at its left. It is the landmark of the place, as solid as a wall, and it stays wholly inside the brown shape.
> - narrow pale blue band: it comes out from under the log, crosses the path and ends under the thicket. A very shallow trickling woodland stream you can walk through, only ankle deep: nearly clear water over sand and pebbles, no dark outline, with a pebbly ford and a few flat stepping stones where the path crosses it.
> Flat on the ground, only where the guide is light green, never on the road: small drifts of white wood anemones at the top left, bluebells at the top right, a ring of tiny red and cream toadstools in the bottom clearing, moss patches, scattered pine needles and fallen leaves, short fern tufts close to the thicket, a few small flat pebbles.
> Keep the light green ground calm and open: flowers and details are small and in drifts at the sides, the middle is plain grass, since characters stand on it. Apart from the dark green and the fallen log, nothing stands up off the ground: no single trees, bushes, fences, posts, big rocks, buildings, people, animals or signs on the light green ground or the road, because the game draws its own. No text, no border, no frame, no rings.
> The bottom of the picture is filler: carry whatever is above it on down.

#### The Forest 2, The Winding Wood

> Look at <canvas> and the reference picture(s) first. Use Garden classic image generation (the image edit tool, with the canvas as the base picture), one picture. Save the picture exactly as the tool gives it as <out> (copy the file, do not resize, crop or redraw it with code). Do not edit any other file. Do not use scripts to draw.
>
> The prompt for the picture:
> Paint over this flat guide and turn it into a finished game field for a cute 2D hunting game, seen from above at a tilt. It is a tracing job: keep EXACTLY its composition. Every border between two colours in the guide must be in the same place in the painting, to the pixel. Nothing may move, grow, shrink, straighten or be added to the silhouette.
> Style: soft hand-painted storybook cartoon, clean shapes with thin dark green outlines, gentle shading, like <the finished field of The Forest 1> (the finished field of the map next door: same brush, same grass, same bushes; copy its look and not its layout) but richer and more natural: no stripes or ruled bands across the grass, instead soft irregular patches of lighter and darker grass that follow the curves of the land.
> What each colour in the guide is:
> - pale blue strip along the top: a pale misty woodland sky with faint rows of distant fir trees, ending at the same straight horizon line.
> - light green: the open ground of an old winding wood, deep cool green moss and grass, a little darker and mossier than the map next door.
> - cream band: a worn earthen forest path, warm tan, with soft mossy edges. At its right end it turns up and ends at the horizon line.
> - dark green: thick, dark old-forest thicket: a solid mass of rounded leafy bushes, ferns and the crowns of small firs packed together with no gaps, clearly raised above the ground, lit from the upper left, with a few mossy tree trunks and roots showing in the darker shaded foot along the edge that faces the clearing. EVERY part of the dark green is filled from edge to edge, right up to the horizon line, the corners and the bottom of the picture: no grass, no sky and no gaps inside it, and nothing rises above the horizon line. The leafy edge follows the dark line exactly. The whole dark bottom of the picture is one unbroken mass of bushes.
> - red shape: a cluster of giant old toadstools, three huge and two smaller, growing tight together and filling the whole red shape from edge to edge: broad red caps with cream spots, thick cream stalks, ferns and moss round their feet. They are the landmark of the place, as solid as a wall, and every cap stays wholly inside the red shape.
> - narrow pale blue band: it comes down from under the thicket at the top, crosses the path and ends under the thicket at the bottom. A very shallow trickling woodland stream you can walk through, only ankle deep: nearly clear water over sand and pebbles, no dark outline, with a wide pebbly ford and a few flat stepping stones where the path crosses it.
> Flat on the ground, only where the guide is light green, never on the road: drifts of violet and pale blue flowers in the bottom left hollow, tiny glowing cream mushrooms in the far right cove, curled orange leaves, moss patches, short fern tufts close to the thicket, a few small flat pebbles by the stream.
> Keep the light green ground calm and open: flowers and details are small and in drifts at the sides, the middle is plain grass, since characters stand on it. Apart from the dark green and the giant toadstools, nothing stands up off the ground: no single trees, bushes, fences, posts, big rocks, buildings, people, animals or signs on the light green ground or the road, because the game draws its own. No text, no border, no frame, no rings.
> The bottom of the picture is filler: carry whatever is above it on down.

#### The Forest 3, The Great Tree

> Look at <canvas> and the reference picture(s) first. Use Garden classic image generation (the image edit tool, with the canvas as the base picture), one picture. Save the picture exactly as the tool gives it as <out> (copy the file, do not resize, crop or redraw it with code). Do not edit any other file. Do not use scripts to draw.
>
> The prompt for the picture:
> Paint over this flat guide and turn it into a finished game field for a cute 2D hunting game, seen from above at a tilt. It is a tracing job: keep EXACTLY its composition. Every border between two colours in the guide must be in the same place in the painting, to the pixel. Nothing may move, grow, shrink, straighten or be added to the silhouette.
> Style: soft hand-painted storybook cartoon, clean shapes with thin dark green outlines, gentle shading, like <the finished field of The Forest 1> (the finished field of the map next door: same brush, same grass, same bushes; copy its look and not its layout) but richer and more natural: no stripes or ruled bands across the grass, instead soft irregular patches of lighter and darker grass that follow the curves of the land.
> What each colour in the guide is:
> - pale blue strip along the top: a pale misty jungle sky with faint distant tall jungle trees, ending at the same straight horizon line.
> - light green: the open ground of a warm jungle clearing, rich mossy green grass.
> - cream band: a worn earthen path, warm tan, with soft mossy edges, that runs in a ring round the tree.
> - dark green: thick, dark old-forest thicket: a solid mass of rounded leafy bushes, ferns and the crowns of small firs packed together with no gaps, clearly raised above the ground, lit from the upper left, with a darker shaded foot along the edge that faces the clearing. EVERY part of the dark green is filled from edge to edge, right up to the horizon line, the corners and the bottom of the picture: no grass, no sky and no gaps inside it, and nothing rises above the horizon line. The leafy edge follows the dark line exactly. Here it is jungle: broad shiny leaves, ferns and hanging vines among the round bushes, and a few red and orange jungle flowers deep inside it. No tree trunks and no roots in it. Nothing of it hangs out over the light green ground. The dark green at the left side, in both corners and along the bottom is filled with bushes too, as densely as at the right.
> - the tree in the middle is painted already: ONE colossal ancient fig tree. Keep it exactly as it is, the same size, in the same place, with the same flat wide crown: it must not grow, rise or spread by one pixel. Only clean its cut edges, add a soft shade on the grass close round its roots, and match its brush to the rest. Plain grass shows between it and the ring path all the way round.
> Flat on the ground, only where the guide is light green, never on the road: in the wide open ground above the ring path, a giant monkey's den: a low flat ring of trampled bare earth and straw, with a few banana skins and fallen red fruit, no taller than grass; a few big fallen leaves, soft flat patches of darker moss with no outline, small drifts of little red and orange flowers at the bottom left and little white flowers at the bottom right, short grass tufts.
> Keep the light green ground calm and open: flowers and details are small and in drifts at the sides, the middle is plain grass, since characters stand on it. Apart from the dark green and the Great Tree, nothing stands up off the ground: no single trees, bushes, fences, posts, big rocks, buildings, people, animals or signs on the light green ground or the road, because the game draws its own. No text, no border, no frame, no rings.
> The bottom of the picture is filler: carry whatever is above it on down.

### The Beach, on curves (1 Jan 2027)

A long map is painted in two halves, each about 16 by 9 with no filler: the left half first, then the right half on a
canvas whose first strip is already the finished left half. The canvas is a richer guide than `<map>.png`: the sea in
three depths outside the shore line, a white line for the foam on it, a band of wet sand inside it, and the landmark
drawn roughly in its place. Both maps' shore lines came back within a few pixels of the layout.

#### Every half

> Paint over this flat guide and turn it into a finished game field for a cute 2D hunting game, seen from above at a tilt. It is a tracing job: keep EXACTLY its composition. Every border between two colours in the guide must be in the same place in the painting, to the pixel. Nothing may move, grow, shrink, straighten or be added to the silhouette. <cont>
> Style: soft hand-painted storybook cartoon, clean shapes with thin dark outlines on the solid things, gentle shading, the same brush as the reference picture field-plains-2.jpg (copy its look, not its layout or its colours). No stripes or ruled bands across the sand: soft irregular patches of lighter and darker sand with fine wind ripples that follow the curves of the shore.
> What each colour in the guide is:
> <what>
> Flat on the sand, only where the guide is sand, never on the path: <terrain>
> Keep the sand calm and open: details are small, flat and in little drifts near the shore, the middle is plain sand, since characters stand on it. Nothing stands up off the sand: no trees, palms, bushes, umbrellas, boats, posts, fences, big rocks, buildings, people, animals or signs on the sand or the path, because the game draws its own. There is no water on the sand. Rocks and water are only where the guide has them. No text, no border, no frame.

#### The Beach 1, left

> what:
> - pale yellow: warm golden beach sand, the open ground people walk on.
> - darker sand band beside the white line: wet sand, smooth, darker and a little shiny, still clearly sand.
> - white line: the edge of the sea, a crisp bright lacy line of foam, unbroken all along the shore. It is the most important line in the picture: dry land on one side, water on the other.
> - pale turquoise beside the foam: shallow sea water, clear, with light ripples and sunlit caustics, clearly water and not sand.
> - mid and dark blue: the sea getting deeper, rich turquoise to blue, with small wave crests and bright glints of sun, a few dark reef patches under the water.
> - darker tan band across the sand: a worn footpath of packed damp sand with soft edges and faint footprints.
> - pale blue strip along the top: a bright noon summer sky with a few soft white clouds, ending at a straight sea horizon, and the blue band under it is the far sea.
> - green shape at the top left: a low wooded headland seen far behind the beach, rounded dark green trees, ending at the same line as in the guide.
> - brown arch in the cove: a big natural sea arch of weathered warm rock standing in the water, with ledges, some moss and a few small seabirds' nests on top, foam round its two feet, the sea seen through the hole. It is the landmark of the place. Same place, same size, same outline as in the guide.
>
> terrain: small shells, two or three orange starfish, bits of seaweed and thin driftwood twigs near the wet sand, a few low tufts of pale dune grass at the top left, tiny pebbles.

#### The Beach 1, right

> cont: The left part of the picture is already finished: keep it exactly as it is, to the pixel, and carry its style, colours, light and brushwork on across the rest so no seam shows.
>
> what:
> - pale yellow: warm golden beach sand, the open ground people walk on.
> - darker sand band beside the white line: wet sand, smooth, darker and a little shiny, still clearly sand.
> - white line: the edge of the sea, a crisp bright lacy line of foam, unbroken all along the shore. It is the most important line in the picture: dry land on one side, water on the other.
> - pale turquoise beside the foam: shallow sea water, clear, with light ripples and sunlit caustics, clearly water and not sand.
> - mid and dark blue: the sea getting deeper, rich turquoise to blue, with small wave crests and bright glints of sun, a few dark reef patches under the water.
> - darker tan band across the sand: a worn footpath of packed damp sand with soft edges and faint footprints.
> - pale blue strip along the top: a bright noon summer sky with a few soft white clouds, ending at a straight sea horizon, and the blue band under it is the far sea.
> - grey ring with blue inside: a rock pool. The grey ring is a low wall of rounded wet boulders, solid, with barnacles and green weed, filling the whole grey ring; inside it clear deep turquoise water with a red starfish, anemones and small coral. Same outline as in the guide.
>
> terrain: small shells, one or two orange starfish, bits of seaweed and thin driftwood twigs near the wet sand, a few low tufts of pale dune grass along the top, tiny pebbles.

#### The Beach 2, left

> cont: It is a warm sunset: peach, coral and rose light, everything painted in the sunset colours of the guide.
>
> what:
> - peach: rosy peach beach sand in the last light of day, the open ground people walk on.
> - darker sand band beside the white line: wet sand, smooth, darker and a little shiny, still clearly sand.
> - white line: the edge of the sea, a crisp bright lacy line of foam, unbroken all along the shore. It is the most important line in the picture: dry land on one side, water on the other.
> - pale turquoise beside the foam: shallow sea water, clear, with light ripples and sunlit caustics, clearly water and not sand.
> - mid and dark blue: the sea getting deeper, teal to dusky blue, with small wave crests and golden glints of the low sun, a few dark reef patches under the water.
> - darker tan band across the sand: a worn footpath of packed damp sand with soft edges and faint footprints.
> - peach strip along the top: a glowing sunset sky with a few long soft pink clouds, ending at a straight sea horizon; the half circle is the sun setting into the sea, with a golden trail of light on the far sea under it. The blue band under the sky is the far sea.
> - brown ship in the cove: the wreck of an old wooden sailing ship, aground and half sunk in the water, leaning a little, with broken planks and dark holes in the hull, a snapped mast with a torn bit of sail and frayed ropes, barnacles and weed at the waterline, foam round its foot. It is the landmark of the place, wholly in the water. Same place, same size, same outline as in the guide.
>
> terrain: small shells, two or three starfish, bits of seaweed and thin driftwood twigs lying flat near the wet sand, a few loose ship planks half buried flat in the sand by the cove, tiny pebbles.

#### The Beach 2, right

> cont: The left part of the picture is already finished: keep it exactly as it is, to the pixel, and carry its style, colours, light and brushwork on across the rest so no seam shows. It is a warm sunset: peach, coral and rose light, everything painted in the sunset colours of the guide.
>
> what:
> - peach: rosy peach beach sand in the last light of day, the open ground people walk on.
> - darker sand band beside the white line: wet sand, smooth, darker and a little shiny, still clearly sand.
> - white line: the edge of the sea, a crisp bright lacy line of foam, unbroken all along the shore. It is the most important line in the picture: dry land on one side, water on the other.
> - pale turquoise beside the foam: shallow sea water, clear, with light ripples and sunlit caustics, clearly water and not sand.
> - mid and dark blue: the sea getting deeper, teal to dusky blue, with small wave crests and golden glints of the low sun, a few dark reef patches under the water.
> - darker tan band across the sand: a worn footpath of packed damp sand with soft edges and faint footprints.
> - peach strip along the top: the sunset sky going on, ending at the same straight sea horizon, with the purple shape a hazy far island. The blue band under the sky is the far sea.
> - pale grey beige band across the neck of sand: a ford only ankle deep, where a thin film of perfectly clear water runs over rippled sand, nearly the colour of the sand, with fine ripples, a few small flat stepping stones where the path crosses and NO white foam line and no dark outline at its two sides: it must read as ground you can walk over, not as sea.
>
> terrain: small shells, two or three starfish, a small coil of old rope, bits of seaweed and thin driftwood twigs lying flat near the wet sand, tiny pebbles.

The Beach 2's halves showed a seam, so a third call was given the joined middle and asked only to repaint a soft band
around it. The barnacles on The Beach 1's rock pool came back as eyes on the boulders and were painted out.

### The Highlands, on curves (1 Jan 2027)

Each map in one picture, on a canvas of 16 by 9 with filler below. The canvas is a richer guide than `<map>.png`: the
crags are drawn as a heap of outlined grey rocks with faces and tops, the cliff above the ground as a band of facets,
and the landmark roughly where it goes. Flat olive or grey for the crags came back as lawn, and an even pattern of
stones came back as paving. An earlier attempt given as a style picture came back as its own layout: don't.

#### Every map

> Paint over this flat guide and turn it into a finished game field for a cute 2D hunting game, seen from above at a tilt. It is a tracing job: keep EXACTLY its composition. Every border between two colours in the guide must be in the same place in the painting, to the pixel. Nothing may move, grow, shrink, straighten or be added to the silhouette.
> Style: soft hand-painted storybook cartoon, clean shapes with thin dark outlines on the solid things, gentle shading, the same brush as the reference picture field-plains-2.jpg (copy its look, not its layout). The place is the Scottish Highlands. No stripes or ruled bands across the grass: soft irregular patches of lighter and darker grass that follow the lie of the land.
> What each colour in the guide is:
> <what>
> Flat on the ground, only where the guide is <ground>, never on the road: <terrain>
> Keep the open ground calm: details are small, flat and low, in drifts at the sides, and the middle is plain grass, since characters stand on it. Apart from the crags, nothing stands up off the ground: no single trees, bushes, fences, posts, big rocks, buildings, people, animals or signs on the open ground or the road, because the game draws its own. No text, no border, no frame.
> The bottom of the picture is filler: carry the grey rocks above it on down.

#### The Highlands 1, The High Tarn

> ground: light green
>
> what:
> - pale blue strip along the top with two rows of soft hills: a cool bright morning sky with light clouds and far misty highland mountains, ending at the same straight horizon line.
> - light green: fresh upland moor grass, the open ground people walk on, bent a little by the wind.
> - tan band: a worn stony drovers' road of packed earth with soft grassy edges.
> - everything drawn as outlined grey rocks: a wild mountain crag, tier behind tier of tall steep cliffs and jagged outcrops with cracked vertical faces towards us and small broken tops, with a little moss, dark heather and bracken in the cracks. Keep it CRAG everywhere the guide has grey rocks: on the left, at the top, on the right, and ALL along the bottom of the picture and in both bottom corners. Natural rough rock of many sizes: never flat paving, cobbles, bricks or a stone wall, and never grass. It is solid, stands much higher than the grass and nobody could walk on it. It reaches right up to the horizon line and the corners.
> - dark slate band between the stones and the grass: the cliff face below the crags, painted as real cracked blue-grey rock with ledges and facets, never a flat smooth band, sheer, facing us, with vertical cracks and ledges, a darker shaded foot where it meets the grass. Where the band is thin (along the near side of the open ground) it is the broken stony lip of the crag in front. The foot of the rock follows the dark line exactly.
> - blue shape in the middle: a deep clear mountain tarn lying up in the crag, clearly deep water, dark blue in the middle and turquoise at the edge, ringed by wet grey boulders. Below it the cliff goes on, unbroken, between the tarn and the grass.
> - white band: a tall waterfall pouring straight down the crag into the tarn, with a cloud of spray where it lands. On both sides of the waterfall the crag is one tall sheer cliff of dark wet rock. The tarn and its waterfall are the landmark of the place. Same place, same size, same outline as in the guide.
> - purple patches: drifts of low purple heather in bloom lying flat on the moor, soft edges, with a few white specks of cotton grass.
> - pale grey patches: flat scree, small loose stones and gravel spilled on the grass at the foot of the crag, ankle deep, clearly walkable.
> The cliff goes all the way round the tarn: left, right and below it there is only bare rock between the water and the dark line, no grass and no moss.
>
> terrain: short wind-bent grass all leaning the same way, little tufts of cotton grass, tiny yellow and white flowers, a few small flat pebbles, damp mossy patches near the foot of the tarn's cliff.

#### The Highlands 2, The Crossroads

> ground: light green
>
> what:
> - pale grey blue strip along the top with two rows of hills: a wide windy highland sky with long thin clouds and blue-grey mountains far off, ending at the same straight horizon line.
> - light green: short wind-bent moor grass, a little greyer and cooler than a meadow, the open ground people walk on.
> - pale grey band: old crossroads of trodden grey gravel with soft grassy edges, where three roads meet.
> - everything drawn as outlined grey rocks: a wild mountain crag, tier behind tier of tall steep cliffs and jagged outcrops with cracked vertical faces towards us and small broken tops, with a little moss, dark heather and bracken in the cracks. Keep it CRAG everywhere the guide has grey rocks: on the left, at the top, on the right, and ALL along the bottom of the picture and in both bottom corners. Natural rough rock of many sizes: never flat paving, cobbles, bricks or a stone wall, and never grass. It is solid, stands much higher than the grass and nobody could walk on it. It reaches right up to the horizon line and the corners.
> - dark slate band between the stones and the grass: the cliff face below the crags, painted as real cracked blue-grey rock with ledges and facets, never a flat smooth band, sheer, facing us, with vertical cracks and ledges, a darker shaded foot where it meets the grass. Where the band is thin (along the near side of the open ground) it is the broken stony lip of the crag in front. The foot of the rock follows the dark line exactly.
> - the big crag in the middle at the top, between the two green lobes, carries the landmark of the place: an ancient ring of tall standing stones on its high top, eight weathered pale grey stones with lichen, some leaning, one fallen flat at the front, round a patch of purple heather, on dark rough moss. The top is high above the open ground, with the sheer cliff under it all the way round. Same stones, same places, same size as in the guide.
> - purple patches: drifts of low purple heather in bloom lying flat on the moor, soft edges.
> - pale grey patches: flat scree, small loose stones and gravel spilled on the grass at the foot of the crags, ankle deep, clearly walkable.
>
> terrain: short wind-bent grass all leaning the same way, little tufts of cotton grass, a few tiny yellow flowers, a few small flat pebbles, thin patches of bare peat.

#### The Highlands 3, The Bull's Corner

> ground: tan gold
>
> what:
> - pale cream strip along the top with two rows of hills: a warm late afternoon sky with a few soft clouds and high blue-grey mountains far off, ending at the same straight horizon line.
> - tan gold: sun-bleached golden highland pasture, dry autumn grass, the open ground people walk on. Golden and ochre, not green.
> - pale cream band: a worn dirt road with soft dry grassy edges.
> - everything drawn as outlined grey rocks: a wild mountain crag, tier behind tier of tall steep cliffs and jagged outcrops with cracked vertical faces towards us and small broken tops, with a little moss, dark heather and bracken in the cracks. Keep it CRAG everywhere the guide has grey rocks: on the left, at the top, on the right, and ALL along the bottom of the picture and in both bottom corners. Natural rough rock of many sizes: never flat paving, cobbles, bricks or a stone wall, and never grass. It is solid, stands much higher than the grass and nobody could walk on it. It reaches right up to the horizon line and the corners.
> - dark slate band between the stones and the grass: the cliff face below the crags, painted as real cracked blue-grey rock with ledges and facets, never a flat smooth band, sheer, facing us, with vertical cracks and ledges, a darker shaded foot where it meets the grass. Where the band is thin (along the near side of the open ground) it is the broken stony lip of the crag in front. The foot of the rock follows the dark line exactly.
> - olive patch high up on the crag at the top, with the white shape on it: a steep grassy slope on top of the high crag, and cut into its turf a huge ancient chalk figure of a charging BULL with lowered horns, one flat shape of white chalk with slightly rough edges, like the old white horses cut into English hills. It is the landmark of the place: one bull, seen from the side, facing right, in the same place, pose, size and outline as in the guide, with the sheer cliff under the slope.
> - purple patches: drifts of low purple heather in bloom lying flat on the pasture, soft edges.
> - pale grey tan patches: flat scree, small loose stones and gravel spilled on the grass at the foot of the crags, ankle deep, clearly walkable.
>
> terrain: short dry wind-bent grass all leaning the same way, scuffed earth and a few hoof prints in the broad part at the top right, a few thistles no taller than the grass, a few small flat pebbles.

### The Ruins, on curves (1 Jan 2027)

The canvas is a richer guide than `<map>.png`: every wall is drawn as a wall, its brick face standing up where it is
north of the ground and its flat top at the ground's edge where it is south, with outlined broken blocks, column drums
and ivy outside it, and the landmark drawn roughly in its place. Every wall came back within 0.3 units at the first try.
The Ruins 1 and 2 are one picture each with filler below; The Ruins 3 is painted in two halves, as The Beach is, with
the finished left half pasted into the right half's canvas. The Ruins 1's finished field is the style picture for The
Ruins 2, The Ruins 2's for The Ruins 3. An edit that was asked for ivy in the rubble put bushes on the grass too: only
its rubble was kept, cut out along the layout's outline.

#### Every map

> Paint over this flat guide and turn it into a finished game field for a cute 2D hunting game, seen from above at a tilt. It is a tracing job: keep EXACTLY its composition. Every border between two things in the guide must be in the same place in the painting, to the pixel. Nothing may move, grow, shrink, straighten or be added to the silhouette.
> Style: soft hand-painted storybook cartoon, clean shapes with thin dark outlines on the solid things, gentle shading, lit from the upper left, the same brush as the reference picture field-plains-2.jpg (copy its look, not its layout). The place is an ancient ruined city of warm honey-coloured limestone that fell down a thousand years ago and that the forest is taking back. No stripes or ruled bands across the grass: soft irregular patches of lighter and darker dry grass.
> What each thing in the guide is:
> <what>
> - everything outside the walls, the outlined stone blocks, round column drums and dark green leaves: the collapsed city, deep heaps of broken masonry. Paint it as real ruins with variety: tumbled wall corners still standing a few courses high, broken arches and window holes, fallen fluted columns lying in pieces, cracked slabs, all sunk in shadow, with ivy, ferns and thick tree roots growing through the stone. Less regular than the guide: big pieces and small ones. No open ground, no grass lawn and no path anywhere in it. It reaches right up to the horizon line, the corners and the bottom edge.
> Flat on the ground, only inside the walls: <terrain>
> Keep the open ground calm: details are small, flat and low, at the sides, since characters stand on it. Inside the walls nothing stands up off the ground<but>: no trees, bushes, fences, posts, loose boulders, pillars, people, animals or signs on the open ground or the road, because the game draws its own. No text, no border, no frame.
> The bottom of the picture is filler: carry the ruins above it on down.

#### The Ruins 1, The Gatehouse

> - the warm strip along the top: a low golden evening sky, with the faint far silhouettes of a broken aqueduct and lone columns in haze and a low hill line, ending at the same straight horizon line.
> - light olive green: dry mossy grass, the open ground people walk on.
> - cream band: a worn old road of packed earth with a few sunken paving stones and soft grassy edges.
> - the two big round towers in the middle with the arch between them: the old GATEHOUSE, the landmark of the place. Two massive round towers of limestone, the left one tall with a jagged broken top, the right one half fallen, and between them a great arch shut for ever by a rusted iron portcullis with black dark behind it, its foot blocked by fallen blocks. Thick old tree roots grip the right tower and run down its stones. Arrow slits, a worn carved lion shield over the arch. Same place, same size, same outline as in the guide.
> - the curved walls of pale brick round the open ground: old thick defence walls of weathered limestone blocks, curved like the rings of round towers and apses, their tops broken and uneven, with worn light top stones, chipped edges, missing blocks, moss in the joints and ivy hanging over. Above the open ground you see the wall's inner face, with a darker shaded foot; below the open ground you look at the top of the wall in front of you, and its outer face goes down. The dark line where wall meets ground is exactly where it is in the guide, all the way round, smooth and curved, never straightened.
> - the short square stubs in the walls: broken buttresses.
> - grey stone rings on the grass: the worn round floor of a fallen tower, flat cracked paving set in rings, sunk level with the grass, grass in the joints, some stones missing. Completely flat.
> - grey patch under the road before the arch: worn flat flagstones, level with the ground.
> - small blue shapes: shallow rain puddles on the ground, ankle deep, clear, with the ground showing through, soft edges and no dark outline.
> - dark green patches: flat soft moss. Pink dots: a small drift of tiny red poppies.
>
> Flat on the ground: short dry grass tufts, a few cracked flat slabs level with the grass, tiny pebbles, thin flat roots creeping in from the foot of the walls, a few small dry leaves.

#### The Ruins 2, The Four Courts

> - the warm strip along the top: a low golden evening sky, with the faint far silhouettes of a broken aqueduct and lone columns in haze and a low hill line, ending at the same straight horizon line.
> - light olive green: dry mossy grass, the open ground people walk on, a little greener and damper than its neighbours.
> - cream band: a worn old road of packed earth with a few sunken paving stones and soft grassy edges.
> - the giant stone head and arm lying in the rubble between the two right courts: a fallen COLOSSUS, the landmark of the place. One enormous ancient statue of a king, broken and half buried: its calm stone face with closed eyes and a worn gold-painted crown band, sunk to the chin in fallen blocks, a long crack across it, and its huge stone arm with a gold bracelet, and at the right its great open stone hand with four fingers and a thumb, palm up. Thick tree roots grow over the neck and the arm, moss and ivy on the forehead and in the palm. It is stone, weathered and grey gold, never skin. The rubble fills every gap round it up to the dark line: it is a solid mass nobody can walk over. Same place, same size, same outline as in the guide.
> - the curved walls of pale brick round the open ground: old thick defence walls of weathered limestone blocks, curved like the rings of round towers and apses, their tops broken and uneven, with worn light top stones, chipped edges, missing blocks, moss in the joints and ivy hanging over. Above the open ground you see the wall's inner face, with a darker shaded foot; below the open ground you look at the top of the wall in front of you, and its outer face goes down. The dark line where wall meets ground is exactly where it is in the guide, all the way round, smooth and curved, never straightened.
> - the short square stubs in the walls: broken buttresses.
> - the small round thing in the middle of the left court: a broken round stone shrine basin, a low round wall of carved blocks full of dark still water. Solid. Same size and place as in the guide, nothing above it.
> - grey stone rings on the grass: the worn round floors of old courts, flat cracked paving set in rings, sunk level with the grass, grass in the joints, some stones missing, a few faded mosaic tiles in blue and terracotta. Completely flat.
> - grey patch where the roads meet: worn flat flagstones, level with the ground.
> - blue shapes: shallow rain puddles on the ground, ankle deep, clear, with the ground showing through, soft edges and no dark outline.
> - dark green patches: flat soft moss. Yellow dots: a small drift of tiny yellow flowers.
>
> Flat on the ground: short grass tufts, moss, a few cracked flat slabs level with the grass, tiny pebbles, thin flat roots creeping in from the foot of the walls.

#### The Ruins 3, The Throne Hall

> - the warm strip along the top: a low golden evening sky, with the faint far silhouettes of a broken aqueduct and lone columns in haze and a low hill line, ending at the same straight horizon line.
> - light olive gold: dry grass and dust, the open ground people walk on.
> - cream band: a worn old processional road of packed earth with sunken paving stones and soft edges.
> - the three tall fluted columns in the middle at the top: broken marble columns of a fallen colonnade, standing at the top of the wall, same place and height as in the guide.
> - the great stone seat at the top under the round arch: the THRONE of a giant king, the landmark of the place. A colossal empty throne of carved limestone on two broad steps, its back cracked from top to bottom, with heavy square arms, and behind it a great round arched niche with a worn golden sun carved in it. Thick tree roots and ivy climb over its left side. One broken fluted column stands on each side. It is solid and stands above the hall. Same place, same size, same outline as in the guide.
> - the tall fluted columns at the top left: broken marble columns of a fallen colonnade, same place and height as in the guide.
> - the curved walls of pale brick round the open ground: old thick defence walls of weathered limestone blocks, curved like the rings of round towers and apses, their tops broken and uneven, with worn light top stones, chipped edges, missing blocks, moss in the joints and ivy hanging over. Above the open ground you see the wall's inner face, with a darker shaded foot; below the open ground you look at the top of the wall in front of you, and its outer face goes down. The dark line where wall meets ground is exactly where it is in the guide, all the way round, smooth and curved, never straightened.
> - the short square stubs in the walls: broken buttresses.
> - grey stone rings: the great round floor of the hall, flat cracked paving set in rings like the rays of a sun, a few faded mosaic tiles in gold and deep red, sunk level with the grass, some stones missing. Completely flat.
> - grey patch under the road: worn flat flagstones, level with the ground.
> - blue shapes: shallow rain puddles on the ground, ankle deep, clear, with the ground showing through, soft edges and no dark outline.
> - dark green patches: flat soft moss. Purple dots: a small drift of tiny violet flowers.
>
> Flat on the ground: short dry grass tufts, a few cracked flat slabs level with the ground, tiny pebbles, thin flat roots creeping in from the foot of the walls, a little dust.

### The Outpost, on curves (1 Jan 2027)

One picture, on a canvas of its own size (it is 16 by 9 already). Everything was drawn into the canvas roughly as it
should look: each stake of the palisade, its foot on the line where the wall is north of the ground and its tips on
the line where it is south, the tent, the tower, the wagon, each lantern. It came back within 0.2 units the first time.
The outline was then moved to the tent's foot and the wagon's canvas.

> Paint over this flat guide and turn it into a finished game field for a cute 2D hunting game, seen from above at a tilt. It is a tracing job: keep EXACTLY its composition. Every border between two colours in the guide must be in the same place in the painting, to the pixel. Nothing may move, grow, shrink, straighten or be added to the silhouette.
> Style: soft hand-painted storybook cartoon, clean shapes with thin dark outlines on the solid things, rich gentle shading, the same brush as the reference pictures (copy their look, not their layout). The place is a hunters' camp at dusk, a small sheltered hollow in a pine wood where travellers rest: cosy, warm, safe. No stripes or ruled bands across the grass: soft irregular patches.
> What is in the guide:
> - strip along the top: a dusk sky, blue violet above and peach at the horizon, a few first stars, far misty violet mountains and a dark row of pine tops, ending at the same straight horizon line.
> - olive green: trodden evening grass, the open ground people walk on, soft and mossy near the walls.
> - tan and pale tan: bare earth trodden smooth by many feet, the roads to the four gates and the wide yard between the shop and the fire, with soft uneven grassy edges, faint cart ruts, footprints and a little straw. Warm lantern and fire light lies on it.
> - the row of brown pointed stakes that winds round the whole camp: a strong timber palisade of thick sharpened logs of uneven height, standing side by side with no gaps, bound with two bands of rope, on a low foot of rough dry stones. It is solid and taller than a person. Its foot, or its pointed tips along the near side at the bottom, follows the edge of the grass exactly, in every curve. Keep every stake row where the guide has one: top, left, right, and all along the bottom.
> - dark green outside the palisade: a dark pine wood, filled with dense low undergrowth, ferns and pine trees standing where the guide has them. Never open grass: nobody can walk there.
> - the red and cream striped tent at the top left: the camp's shop, a big round market tent with a scalloped awning, a wooden counter across its front and glowing shelves of helmets, swords and potion bottles inside, and a red banner on top. Same place, same size, same outline.
> - the timber watchtower beside it with the blue grey roof, a lit window, crossed legs and a blue banner.
> - lanterns: small iron and glass lanterns with warm yellow light and a soft glow on the wood round them, exactly where the guide has them.
> - at the bottom, outside the palisade: a covered wagon with a cream canvas and two spoked wheels, crates, barrels, and a small cream tent with a warm light inside.
> - the bonfire: a round ring of grey stones with crossed logs and a lively orange fire, on scorched earth. It is the heart of the camp. Same place and same size, the flames no taller than in the guide.
> - three patterned woven rugs lying completely flat on the ground round the fire, with tassels: thin cloth, no shadow, no height.
> - pale grey ovals in front of the shop: flat worn flagstones sunk level in the earth.
> - small pale blue patches: shallow puddles that mirror the evening sky, ankle deep.
> Flat on the ground, only on the olive green: short grass tufts, a few tiny white and yellow flowers, fallen pine needles, small flat pebbles, near the walls.
> Keep the open ground calm: details are small, flat and low at the sides, since characters stand on it. Apart from the palisade, the tent, the tower and the bonfire, nothing stands up off the open ground: no benches, log seats, stools, posts, trees, bushes, crates, pots, cooking spits, people, animals or signs on the grass, the earth or the roads, because the game draws its own. No text, no border, no frame.

### The Mountains, on curves (1 Jan 2027)

The canvas is a richer guide than `<map>.png`, as The Ruins' is: a cliff with a snow lip and icicles wherever the
mountain stands above the ground, a snowy brink wherever it falls away below, and big masses of rock and ice under snow
blankets outside. Each map is one picture (The Mountains 1 is 16 by 9 by itself, the others have filler below), then one
or two edits. Besides field-plains-2.jpg, Gemini gets a sheet of scraps of finished rock, ice and snow, cut from an
attempt whose walls were in the wrong place. Three things to know:

- The first picture traces the guide to the pixel and leaves the cliffs as flat panels. An edit that changes "only the
  surfaces of the cliffs, inside their own silhouettes" finishes them without moving a line. Asked to "repaint the
  mountains" it moved all of them.
- The mammoth came out best in an early picture. It was cut out along its ice block and put into the next canvas with
  "painted already: keep it exactly".
- The Mountains 3's path was painted darker than the snow, and under the dusk it read as a ditch. Its colour was made paler
  than the snow by a script, and the shine taken off the pools the same way.
- The painting's horizon came back 4 pixels high, and the light keeps the sky's colours, so a pale line ran across the
  dusk. The sky is stretched those 4 pixels when the picture is cut to size.

#### Every map

> Paint over this flat guide and turn it into a finished game field for a cute 2D hunting game, seen from above at a tilt. It is a tracing job: keep EXACTLY its composition. Every border between two things in the guide must be in the same place in the painting, to the pixel. Nothing may move, grow, shrink, straighten or be added to the silhouette.
> Style: soft hand-painted storybook cartoon, clean shapes with thin dark blue outlines on the solid things, gentle shading, lit from the upper left, the same brush as the reference picture field-plains-2.jpg (copy its look, not its layout). <place> No stripes or ruled bands across the snow: soft irregular patches that follow the lie of the land.
> What each thing in the guide is:
> <what>
> - everything outside the open ground, the outlined masses of rock and ice under white blankets: a wild high mountain, painted richly: big natural masses of weathered slate blue rock with ledges, cracks and facets, glowing turquoise glacier ice with deep blue crevasses, and flowing blankets of soft thick snow with rounded edges and blue shadows lying over them, a few snowy little firs up in the rocks. Natural and uneven, never a regular pattern, never flat polygons, never a brick wall. It is solid and high and nobody could walk on it. No open snowfield and no path anywhere in it. It reaches right up to the horizon line, the corners and the bottom edge.
> - the band of upright blue and grey facets under a white wavy cap, where the mountain stands ABOVE the open ground: a sheer cliff face towards us, long stretches of broken slate rock with ledges and long stretches of fluted turquoise glacier ice, with icicles hanging from a thick rounded overhanging lip of snow, and a darker shaded foot. The foot follows the dark line exactly.
> - the white wavy rim with facets under it, where the mountain lies BELOW the open ground: the snowy brink of the ledge, thick rounded snow, and its cliff falling away towards us. The dark line where the open ground ends is exactly where it is in the guide, all the way round, smooth and curved, never straightened.
> Flat on the ground, only inside the dark line: <terrain>
> Keep the open ground calm: details are small, flat and low, since characters stand on it. Inside the dark line nothing stands up off the ground: no trees, rocks, boulders, ice blocks, snowmen, fences, posts, people, animals or signs on the open ground or the road, because the game draws its own. The open ground is a little darker and greyer than the pure white snow caps round it. No text, no border, no frame.
> The bottom of the picture is filler: carry the snow-capped mountain above it on down.

#### The Mountains 1, The Pass Road

> The place is a mountain pass on a glacier in late winter, on a clear bright morning.
>
> - the strip along the top with two rows of peaks: a clear light morning sky, blue above and warm cream at the horizon, with far snowy mountains, ending at the same straight horizon line.
> - pale grey blue: packed snow, the open ground people walk on, three ledges one above the other joined by wide bends.
> - tan band: a worn mountain road of trodden earth and grit showing through the snow, with soft snowy edges and faint cart ruts.
> - the big block of clear blue ice in the lower cliff at the right with the brown animal in it: the landmark of the place. A huge woolly MAMMOTH frozen whole inside the glacier, seen from the side through clear blue ice, facing right: shaggy dark brown coat in long locks, domed head, small ear, closed peaceful eye, trunk hanging down, two great curved cream tusks. The ice in front of it is like thick old glass, with pale cracks, tiny bubbles and a soft shine, so it is a little blue and misty: it is clearly INSIDE the ice wall and not standing on the ground. A thick lip of snow with icicles hangs over it. Same place, same size, same outline as in the guide.
> - blue shapes with a pale rim: shallow puddles frozen through, level with the ground: a thin skin of MATT, frosted, milky pale blue ice, dusted with snow, with a few fine white cracks and soft feathered snowy edges. No dark outline, no gloss, no reflections, no open water: it is clearly safe rough ground you can walk over.
> - soft white shapes: low wind-blown drifts of powder snow, ankle deep, with soft edges.
> - thin curved lines: faint wind ripples in the snow.
> - soft green shapes: patches where the wind has swept the snow thin, short frosted alpine turf with tiny pale blue and white flowers, completely flat.
> - small blue marks: a light trail of wolf pawprints pressed in the snow.
>
> Flat on the ground: wind ripples, a few small flat grey pebbles along the road, tiny tufts of frosted grass, a few fine cracks in the packed snow near the cliffs.

#### The Mountains 2, The Horseshoe

> The place is a high mountain bowl at a holy spur, in the last snow of winter, in soft lilac afternoon light.
>
> - the strip along the top with two rows of peaks: a soft lilac and rose afternoon sky with far snowy mountains, ending at the same straight horizon line.
> - pale lilac grey: packed snow, the open ground people walk on, a wide horseshoe round the spur.
> - greyish pink band: a worn pilgrims' road of trodden gravel showing through the snow, with soft snowy edges.
> - the big crag in the middle at the top, between the two arms of the open ground: a high spur with sheer cliffs of rock and blue ice all the way round its foot, and on its flat snowy top the landmark of the place, a small Himalayan mountain SHRINE: a white domed stupa with a gold band and a golden ringed spire on two stone steps, with a little dark red door, and strings of small square prayer flags in blue, white, red, green and yellow running from the spire to four wooden poles, and three little cairns of stacked stones. The top is high above the open ground. Same things, same places, same size as in the guide, all of it inside the top of the crag.
> - blue shapes with a pale rim: shallow puddles frozen through, level with the ground: a thin skin of MATT, frosted, milky pale blue ice, dusted with snow, with a few fine white cracks and soft feathered snowy edges. No dark outline, no gloss, no reflections, no open water: it is clearly safe rough ground you can walk over.
> - soft white shapes: low wind-blown drifts of powder snow, ankle deep, with soft edges.
> - thin curved lines: faint wind ripples in the snow.
> - soft grey green shapes: patches where the wind has swept the snow thin, frosted turf and lichen, completely flat.
> - small blue marks: a light trail of pawprints pressed in the snow.
>
> Flat on the ground: wind ripples, a few small flat grey pebbles along the road, a few fine cracks in the packed snow near the cliffs, a few tiny scraps of fallen prayer flag near the spur.

#### The Mountains 3, The Summit Shelf

> The place is a shelf near the summit of a great mountain, deep in winter, at dusk.
>
> - the strip along the top with two rows of peaks: a dusk sky, deep blue above and a last peach glow at the horizon, with far violet snowy mountains, ending at the same straight horizon line.
> - pale blue: wind-packed snow, the open ground people walk on. At the left a narrow pass, at the right a broad round shelf.
> - grey lilac band: a worn path of trodden old snow and grit, with soft edges, that fades out on the shelf.
> - the great dark peak in the top right corner, which rises above the horizon into the sky: the landmark of the place, the DEN of a giant yeti. A steep snow-capped summit crag of dark slate rock, and high up in it a dark cave with long icicles hanging over its mouth like teeth and a small warm amber glow deep inside. On the snowy ledge before the cave, high above the shelf, a torn red expedition flag on a leaning pole and a few old bones. Under the ledge the crag falls sheer and unclimbable down to the dark line. Same place, same size, same outline as in the guide.
> - the two big snow-capped horns of rock and ice at the top and the bottom, between the pass and the shelf: steep solid ridges, like a gateway, exactly as wide and as long as in the guide.
> - blue shapes with a pale rim: shallow pools frozen through (the big one in the middle of the shelf too), level with the ground: a thin skin of MATT, frosted, milky pale blue ice, dusted with snow, with a few fine white cracks and soft feathered snowy edges. No dark outline, no gloss, no reflections, no open water: it is clearly safe rough ground you can walk over.
> - soft white shapes: low wind-blown drifts of powder snow, ankle deep, with soft edges.
> - thin curved lines: faint wind ripples in the snow.
> - dull blue grey shapes: patches where the wind has scoured the snow down to old grey ice and grit, completely flat.
> - big blue marks: one trail of GIANT pawprints, each as big as a person's body, pressed softly into the snow, from under the den across the shelf.
>
> Flat on the ground: long soft wind ripples, a few fine cracks in the packed snow, faint long grooves where old avalanches slid down the shelf from top to bottom.

#### The finish

> Edit the first picture and change only what is listed. Everything else, above all every line where cliff or snow lip meets the open ground, the landmark, the road, the colours and the framing, stays exactly as it is, in the same place to the pixel. Nothing new may stand on the open ground.
> Change only the surfaces of the cliffs and mountains outside the open ground. They are still made of ruled upright rectangles and flat panels: repaint those surfaces, inside their own silhouettes, in the finish of the second picture. Dark slate becomes broken natural rock with slanting cracks, ledges and facets and soft light from the upper left; turquoise becomes flowing glacier ice with slanting flutes, deep blue clefts and pale highlights. Each cliff keeps its exact height, its foot line and its snow lip. The snow blankets on the mountains get soft blue shadows underneath. No parallel vertical lines left anywhere.

### The Blossom Terraces 1 to 4, on curves (1 Jan 2027)

One picture a map, each over a canvas that draws everything roughly as it should look: every fitted stone of the
terrace walls, the coping stones, leafy bushes, the brook with its banks and ripples, and the landmark. The sky strip,
the cherry trees on the banks and the oldest tree were painted already and pasted into the canvas, with the words
"painted already, keep it". The Terraces 3 is nearly square, so it asks for 5:4. All four came back within 0.2 units; The
Terraces 3 sat 0.2 high from the middle down and was shifted. A flat circle drawn round a lantern came back as a flat
circle: leave glows to the words, or ask an edit for "a glow that fades out to nothing with no edge".

The words every map shares:

> Paint over this flat guide and turn it into a finished game field for a cute 2D hunting game, seen from above at a tilt. It is a tracing job: keep EXACTLY its composition. Every border between two things in the guide must be in the same place in the painting, to the pixel. Nothing may move, grow, shrink, straighten or be added to the silhouette.
> Style: soft hand-painted storybook cartoon, clean shapes with thin dark outlines on the solid things, rich gentle shading, the same brush as the reference picture field-plains-2.jpg (copy its look, not its layout). The place is a Japanese hillside garden of stepped terraces in cherry blossom time, <hour>. No stripes or ruled bands across the grass: soft irregular patches of lighter and darker grass.
> What each thing in the guide is:
> <the map's own list>
> - the curved grey stone walls with the row of pale stones on top, all the way round the open ground: low terrace walls of old fitted stone, as in a Japanese castle garden. Every stone is a different size and shape, rounded and snugly fitted, never rows of bricks, with a little moss and tiny ferns in the joints, and a row of flat worn coping stones on top. Above the open ground you see the wall's face, one step up the hill, with a soft dark shade at its foot; below the open ground you look at the coping stones at the lip, and the face goes down the hill on the far side. The line where wall meets grass is exactly where it is in the guide, smooth and curved, never straightened.
> - everything outside the walls, the heaps of leafy green shapes, some with pink dots: a thick wild bank of azalea bushes, packed close with no gaps, in several greens, some covered in small pink blossoms. Paint real leafy shrubs with hundreds of little painted leaves, soft uneven edges, big and small ones mixed, soft light on top and deep blue green shade between them, here and there a fern. No hard dark outline round each bush and no pattern of scales. Never open grass and never a path there: nobody can walk on them. They reach right up to the horizon line, the corners and the bottom edge.
> - blue band with white lines: a shallow clear garden brook that runs down the hill, ankle deep, with pebbles showing through and small white ripples that follow its bends. Low rounded stones sit along both banks exactly where the guide has them. Same width everywhere as in the guide. <brook>
> Flat on the ground, only on the grass inside the walls: <terrain>
> Keep the open ground calm: details are small, flat and low, at the sides, since characters stand on it. Inside the walls nothing stands up off the ground: no trees, bushes, fences, posts, lanterns, boulders, people, animals or signs on the open ground or the road, because the game draws its own. No text, no writing, no border, no frame.
> <filler>

The Terraces 1, early on a fresh, clear spring morning, with cool soft light from the upper left and dew on the grass:

> - the strip along the top: it is painted already. Keep it: a pale blue morning sky, pink cherry trees, soft green hills and small kites, ending at the same straight horizon line.
> - light green: short fresh spring grass, the open ground people walk on. The slightly deeper green patches are only a soft change of green in the grass, pale and fresh, never brown or olive, the paler ones sunlit grass.
> - cream band: a worn garden path of pale packed earth with a few small sunken flat stones and soft grassy edges.
> - the short rows of flat grey bars across the path: broad shallow old stone steps, sunk almost level with the ground.
> - the great red gate in the middle at the top: a giant vermilion TORII, the landmark of the place, the gate of a hill shrine. Smooth painted red wood with soft shading, black curved top beam and black feet, a small golden plaque without any writing, and a thick twisted straw rope with clean bright white zigzag paper streamers. It stands on a round raised stone terrace with pale raked gravel, and below it is a second round terrace planted with azaleas, each with its own fitted stone wall. Worn stone stairs lead up between the two, with a clean white stone fox statue with a red bib on each side of their foot. Same place, same size, same outline as in the guide.
> - the pink trees on the banks: painted already, keep them.
> - the small grey stone lanterns out on the walls: mossy stone garden lanterns with a square lit window, same place and size.
>
> The brook: At its top it pours out of the wall as a little waterfall with white foam at its foot, and at the bottom it spills over the lip of the wall.
>
> Flat on the ground: short grass tufts, a few tiny white daisies, loose pink petals, and loose drifts of tiny fallen cherry petals, pink and white, scattered where the guide has them, straight on the grass with no patch or oval under them. The flat grey ovals are stepping stones, level with the grass, and in the brook level with the water.

The Terraces 2, on a sunny, lazy spring afternoon, with warm golden light from the upper left:

> - the strip along the top: it is painted already. Keep it: a warm cream afternoon sky, apricot blossom trees, soft green hills and small kites, ending at the same straight horizon line.
> - light green: short warm sunlit grass, the open ground people walk on. Lighter and deeper areas melt softly into each other.
> - tan band: a worn garden path of pale packed earth with a few small sunken flat stones and soft grassy edges.
> - the short rows of flat grey bars across the path: broad shallow old stone steps, sunk almost level with the ground.
> - the tall tower in the middle at the top: a three-storey Japanese PAGODA, the landmark of the place. Red timber posts and beams, cream plaster walls, a closed dark red door, three slate blue tiled roofs with upturned corners and thin gold edges, and a golden ringed spire. It stands on a raised stone terrace of pale gravel with a low hedge of azaleas before it. Same place, same size, same outline as in the guide, taller than the horizon.
> - the two waterfalls, one on each side of the pagoda: the TWIN FALLS. On each side a round rocky terrace of fitted stone with a small clear pool on top, from which a white and pale blue curtain of water drops straight down into the brook, with white foam at its foot.
> - at the bottom, outside the wall, the round pool ringed with stones: a koi pond with clear blue water, two or three orange and white carp, a few lily pads, and a small arched red wooden footbridge over it. Same place and size.
> - the pink trees on the banks: painted already, keep them.
> - the small grey stone lanterns out on the walls: mossy stone garden lanterns with a square lit window, same place and size.
>
> The brook: There are two of them, one under each waterfall, and at the bottom each spills over the lip of the wall.
>
> Flat on the ground: short grass tufts, a few tiny white and yellow flowers, and loose drifts of tiny fallen cherry petals, pink and white, scattered where the guide has them, straight on the grass with no patch or oval under them. The flat grey ovals are stepping stones, level with the grass, and in the brook level with the water.

The Terraces 3, in the golden hour of a still spring evening, with low amber sunlight from the upper left, long soft violet shade, and the lanterns just lit:

> - the strip along the top: it is painted already. Keep it: a peach and rose evening sky with a low sun, pink blossom trees, violet hills and strings of paper lanterns on poles, ending at the same straight horizon line.
> - olive gold: short grass in golden evening light, the open ground people walk on. Lighter and deeper areas melt softly into each other.
> - tan band: a worn garden path of pale packed earth with a few small sunken flat stones and soft grassy edges.
> - the short rows of flat bars across the path: broad shallow old stone steps, sunk almost level with the ground.
> - the building at the top right: an old temple BELL TOWER, the landmark of the place. A huge old bronze bell with a green patina hangs under a heavy curved slate blue tiled roof with golden fish ornaments on the ridge, on thick red brown timber posts, over a broad stone base, with a hanging wooden log beside it to ring it. Low sunlight glints on the bronze. It stands on its own stone terrace planted with azaleas. Same place, same size, same outline as in the guide.
> - the rows of stone lanterns on the two long planted walls between the lawns: mossy grey stone garden lanterns with a square window of warm yellow candlelight and a soft golden glow round each. Same number, same places, same size.
> - the dark arch in the wall with water coming out: an old round stone culvert, from which the brook comes out from under the hill with a little white foam.
> - the pink trees on the banks: painted already, keep them.
>
> The brook: There are two pieces of it. The upper one comes from a waterfall in the top wall and spills over the lip into the planted wall; the lower one comes out of the dark stone arch and spills over the lip of the wall at the bottom. The water mirrors a little of the peach sky.
>
> Flat on the ground: short grass tufts, a few tiny white flowers, and loose drifts of tiny fallen cherry petals, pink and white, scattered where the guide has them, straight on the grass with no patch or oval under them. The flat ovals are stepping stones, level with the grass, and in the brook level with the water.

The Terraces 4, on a clear spring festival night, in blue moonlight, with warm orange pools of light round every lantern and stall:

> - the strip along the top: it is painted already. Keep it: a deep violet blue night sky with stars, glowing paper lanterns floating up, dark blue hills and strings of lanterns, ending at the same straight horizon line. If there is a vertical seam in the sky, smooth it away.
> - deep green: GRASS, a mown night lawn in moonlight with many visible short blades and tufts, the open ground people walk on. It must read at once as grass, never as water: no flat smooth teal, no ripples, no reflections. Lighter and deeper areas melt softly into each other.
> - the great tree in the middle at the top: the OLDEST TREE, a huge ancient cherry tree in full bloom, the landmark of the place. It is painted already: keep its trunk, branches, roots and pink blossom exactly, same place, same size, and only let the lantern light warm its bark and the lowest blossoms. A thick twisted straw rope with clean white zigzag paper streamers is tied all the way round its trunk, curving with the bark and as wide as the trunk, its ends out of sight. Its roots rest on top of the low stone wall before it.
> - the big grey rings in the middle: the festival ground's old round floor of flat worn paving stones set in rings, sunk level with the grass, some cracked, a little moss in the joints, with a small flower of five pale pink stones set in the very middle. Completely flat, nothing stands on it.
> - grey band: a worn path of pale flat earth and sunken stones with soft grassy edges. The short rows of flat bars across it are broad shallow old stone steps, sunk almost level with the ground.
> - the three small market stalls on the banks with striped awnings: festival food stalls behind the wall, each with a wooden counter, a glowing warm yellow inside and two round red paper lanterns: the blue one sells paper pinwheels, the red one dumplings on sticks in pink, white and green, the purple one white, yellow and red fox masks. Paint them as real little wooden stalls with depth: cloth awnings with soft folds and shade, wood grain, the light falling out over the counter. Nobody stands in them. Same place, same size, same outline.
> - the small grey stone lanterns out on the walls: mossy stone garden lanterns with a square window of warm yellow light and a soft golden glow, same number, same places, same size.
>
> Flat on the ground: short grass tufts, a few tiny pale flowers, and loose drifts of tiny fallen cherry petals, pink and white, scattered where the guide has them, straight on the ground with no patch or oval under them.

### The Desert, on curves (1 Jan 2027)

The canvas is a richer guide than `<map>.png`: layered sandstone cliffs drawn band by band along the outline, a crowd of
flat-topped mesas outside it, soft drifts and grain in the sand, and the salt pans, cracked clay, ripples and landmark
where they go. Each map is one picture with filler below (The Desert 3 has a strip of it on the right). Four things to
know:

- What the canvas draws is what comes back. Round flat tops came back as pancakes; uneven tops with cracks, pits and
  chipped edges came back as mesas.
- The palms on the oasis island and the arch came out best in early pictures. Each was cut out and put into the next
  canvas.
- Told that the land outside is "a maze of mesas and rock stacks", two pictures in four put rocks on the sand or turned
  the mesas to sand. "Every one of them stays, and the open sand stays EMPTY" held.
- The Desert 3's skull grew a horn and a sand heap past the line. That strip of ground was put back from the canvas by a
  script, and the sunset was dimmed a little so the vulture's red ring still shows on it.

#### Every map

> Paint over this flat guide and turn it into a finished game field for a cute 2D hunting game, seen from above at a tilt. It is a tracing job: keep EXACTLY its composition. Every border between two things in the guide must be in the same place in the painting, to the pixel. Nothing may move, grow, shrink, straighten or be added to the silhouette.
> Style: soft hand-painted storybook cartoon, clean shapes with thin dark outlines on the solid things, rich gentle shading, the same brush as the reference picture field-plains-2.jpg (copy its look, not its layout). The place is a sandstone desert, <hour>.
> What each thing in the guide is:
> <what>
> - the curved banded cliffs all the way round the open ground, with the pale rim on top: sheer walls of layered sandstone, worn by wind, in uneven bands of rust red, burnt orange, ochre and a thin cream band here and there, with vertical cracks, shallow hollows, little ledges and crumbled bits at the foot inside the cliff's own shape. Above the open ground you see the cliff's tall face, sunlit folds and shaded hollows, with a narrow soft brown shade at its foot that melts into the sand, never a hard-edged band; below the open ground you look at the pale sunlit rim at the edge of the rock, and the face drops away out of sight. The line where rock meets sand is exactly where it is in the guide.
> - everything OUTSIDE the cliffs, at the left, right, top and the whole bottom of the picture, the crowd of flat-topped layered stones over dark red gaps: a maze of sandstone mesas and buttes with flat weathered tops and steep layered sides, deep dark shaded clefts between them. Same places and sizes as in the guide: every one of them stays, none may turn into sand, and none is ever added on the sand inside the cliffs. Paint real rock: rough chipped edges, cracks, pits, wind-carved grooves, soft sunlight on the tops, cool violet shade in the clefts, now and then a tiny dry shrub. No smooth pancake look, no sand dunes and never a flat walkable floor there: nobody can walk on them. They reach right to the horizon line, the corners and the bottom edge.
> - the plain sand inside the cliffs: soft wind-blown desert sand, the open ground people walk on, in gentle irregular patches of lighter and deeper sand that melt into each other, with a fine hand-painted grain and soft warm brushwork, never one flat colour and never a blurred box. No stripes across the whole ground.
> - the short thin wavy lines in the sand: small low wind ripples, flat on the ground, only where the guide has them. Never a dune, never a heap with a bright crest or a dark side.
> - wider darker band in the sand: a worn caravan track of trodden sand with soft edges and a few faint footprints.
> <terrain>
> Keep the open ground calm: details are small, flat and low, at the sides, since characters stand on it. The open sand in the middle stays EMPTY, exactly as in the guide. Inside the cliffs nothing stands up off the ground apart from what is named above: no cactus, tree, bush, rock, post, people, animals or signs on the sand or the track, because the game draws its own. No text, no writing, no border, no frame.

#### The Desert 1, The Oasis

> The place is a sandstone desert, on a bright hot clear morning, with warm light from the upper left.
>
> - the strip along the top: a clear blue morning sky, pale near the horizon, distant rose sandstone mesas and smooth far dunes, ending at the same straight horizon line.
> - the pool in the left half with the palms: the OASIS, the landmark of the place, lush and inviting. Clear turquoise and green water, darker in the middle, pale and bright along its edge, with soft ripples, sun glints, a few lily pads with pink flowers and clumps of tall green reeds and bulrushes standing in the water by the shore. In it a small sandy green island with three leaning date palms with big feathery crowns. The pool, the island, the palms and the reeds keep exactly their place, size and outline: the crowns stay inside the pool.
> - the green ring round the pool: fresh short grass and little water plants that thin out into the sand, flat and low: people walk on it.
> - white shape with a net of thin lines: a dry salt pan, a thin flat crust of pale salt cracked into uneven plates, level with the sand, its edge crumbling softly into it.
> - orange shape with a net of thin lines: a patch of sun-baked cracked clay, flat and level with the sand, edges crumbling softly into it.

#### The Desert 2, The Canyon

> The place is a sandstone desert, in the hot golden light of early afternoon, with warm light from the upper left.
>
> - the strip along the top: a pale turquoise afternoon sky turning cream near the horizon, distant rose sandstone mesas and smooth far dunes, ending at the same straight horizon line.
> - the tall banded ring of rock in the middle at the top, with a hole in it: painted already, keep it as it is and only clean its edge against the sky: a giant natural sandstone ARCH, the landmark of the place, carved by the wind out of the mesa, taller than the horizon. Thick uneven layers of rust red, orange and cream stone, deep cracks, a worn rounded inner edge, sunlight on its left shoulder and cool violet shade inside its right leg. Through the hole you see pale sky and far dunes above, and below them a deep shaded rocky hollow full of fallen blocks, never sand: nobody can walk under it. Same place, same size, same outline as in the guide.
> - the round dark patch at the bottom right, where the track ends, with a few stones about it: a shallow sunken hollow of darker sand that the sand trickles into from all sides, with fine rings and a few cracks. It is flat enough to stand on: no black hole.
> - white shape with a net of thin lines: a dry salt pan, a thin flat crust of pale salt cracked into uneven plates, level with the sand, its edge crumbling softly into it.
> - orange shape with a net of thin lines: a patch of sun-baked cracked clay, flat and level with the sand, edges crumbling softly into it.

#### The Desert 3, The Sink

> The place is a sandstone desert, at dusk just after sunset, in violet, plum and dusty rose, with a last warm peach glow from the upper left.
>
> - the strip along the top: a dusk sky from deep violet through rose to a warm orange glow at the horizon, a few faint stars, dark violet far mesas and dunes, ending at the same straight horizon line.
> - the huge skull with the ribs and spine at the right, lying in the rock: the bones of an ancient giant desert WYRM, the landmark of the place, half buried in the mesa with its jaws open toward the sand. Old weathered ivory bone with cracks, chips and soft mauve shade, a deep dark eye socket, long curved fangs, two swept back horns, thick vertebrae with spikes, and curved ribs sinking into the rock. A little sand has gathered in its jaw. Same place, same size, same outline as in the guide.
> - the faint swirl in the middle of the sand: the SINK, where the sand slowly turns and sinks. Broad soft spiral furrows, flat on the ground and low, the same dusk sand colour a little darker toward the middle. People walk over it: no hole, no pit, no dune and no dark rim.
> - pale rose shape with a net of thin lines: a dry salt pan, a thin flat crust of pale salt cracked into uneven plates, level with the sand, its edge crumbling softly into it.
> - dark red shape with a net of thin lines: a patch of sun-baked cracked clay in dusk light, flat and level with the sand, edges crumbling softly into it.

The Desert 3's cliffs are "plum, wine red, dusty rose and a thin peach band", its sand "dusty rose".

### The Caverns 1 to 4 and The Lantern Camp, on curves (2 Jan 2027)

Each map went through the same steps. A canvas drawn by script holds everything roughly as it should look (the cliff as
upright rounded posts, the lip as a row of stones, the rock as dark ovals, the chasms, puddles, trail and landmark), and one
call finishes it into flowstone. Asked only to trace, Gemini gave the canvas back almost unchanged: say that it is a
placeholder and what each part has to become. The finish comes from a sheet of scraps (cliff, lip, chasm, floor) cut from a
finished map. A whole finished map as the style picture put that map's walls into the next one.

The foot of the cliff came down over the floor by up to 1.3 units here and there. Where that looked good the outline moved to
the paint. Elsewhere the picture was stretched up or down column by column until the two met, which doesn't show in rock. A second
call then finished the floor (The Caverns 1, 3 and 4), and one took out heaps of rock painted under the camp's stall and tent: the
word "ledge" had put them there.

The words every map shares:

> The first picture is a half finished game background of a dark cave, seen from above at a tilt: a winding pale cave floor inside dark rock. All of it is still flat vector placeholder art: rows of identical posts, rows of identical pebbles, a pavement of identical ovals. Finish it as rich hand-painted storybook scenery. The second picture is a sheet of scraps cut from finished maps of the same cave, only to show the brush and the finish wanted for cliffs, rock lips, chasm edges and floor. Nothing in it is a layout, and its colours are not wanted: the layout and the colours come from the first picture alone.
> <the map's colours>
> Repaint these:
> 1. The posts along the upper side of the cave floor become one continuous wet cliff of FLOWSTONE that rises to the top of the picture: melted-wax folds and rippled draperies of limestone flowing down in long smooth curves, broad bulging masses beside slender columns and fringes of stalactites, varied widths, crisp soft highlights on the upper left, deep shade in the folds, a dark shaded foot. Its foot ends EXACTLY on the dark line where the cave floor begins: no fold, drip, stalagmite or boulder of it comes down over the floor.
> 2. The pebbles along the lower side become one continuous bulging LIP of smooth water-worn rock, long rounded masses of different lengths with a bright pale lit top edge.
> 3. The pavement of dark ovals everywhere else becomes solid dark cave ROCK: large calm natural masses with ledges, clefts and folds, big shapes next to small ones, very dark with faint light on the upper edges, here and there stalagmites and broken columns. No ovals, no cobbles, no scales, no paving.
> 4. The black shapes with stalagmite tips are bottomless CHASMS: pitch black, with a sheer rock edge.
> 5. The cave floor gets a painterly worn stone surface: soft mottled patches and fine cracks, calm and clearly lighter than the rock. Remove the little outlined pebbles and put no loose stones on it. The pale band is a trail worn by feet: the same stone as the floor but a little paler and smoother, with soft broken irregular edges, no outline. The flecked patches are low velvety moss with feathered edges, in their own colour. The blue shapes are puddles: thin clear films of water lying flat on the stone, which shows through them, with a faint sheen, no outline and no rim.
> <the map's own list>
> Everything stays exactly where it is, to the pixel: the dark line where rock meets cave floor, the trail, the puddles, the chasms, the landmark and the framing. Nothing stands on the cave floor. No text, no border.

The Caverns 1, in cool slate blue and violet limestone with warm daylight from the cave mouth at the far right:

> 5. The dark round hollow with strings of light is a GLOW-WORM GROTTO: paint a deep natural hollow in the flowstone with an uneven rocky mouth fringed by small stalactites, its roof hung with dozens of hair-fine silk threads beaded with tiny shining blue green drops of uneven lengths, like a living curtain of stars, over a small still pool that mirrors them, with a soft turquoise glow on the rock round its mouth.

The Caverns 2:

> 6. The landmark is the MOLES' MINE in the upper wall at the left: an old timber mine entrance with a thick square frame of rough round logs, pitch dark inside, a small warm lit oil lantern hanging from its beam, built into the flowstone. To its left a battered iron mine cart heaped with glowing ice blue crystals, to its right a cluster of the same glowing blue crystals growing out of the rock with a pickaxe leaning beside it. They glow softly and tint the rock round them blue. The cart, crystals and pickaxe stand wholly on the rock ledge, above the dark line, never on the floor.
> 7. The rails that bend out of the mine are a narrow old mine track, half sunk in the earth floor, rusty rails on worn sleepers, completely flat, ending in the trail.
> 8. At the top in the middle is the SINKHOLE, a shaft up to the desert: a soft beam of warm daylight falls on the floor there, and thick brown tree roots hang down the wall on both sides of it.
>
> The colours: warm brown and umber limestone and packed earth floor, olive green moss, near black brown rock outside. Not blue, not violet.

The Caverns 3:

> 6. The landmark is THE GEODE, the big open ring in the middle: a giant split geode lying on the cave floor, like a broken crescent wall. Its outside is a rough lumpy grey stone rind, its inside a dense lining of glowing amethyst crystals, violet, lilac and white, with sharp facets, pointing into the hollow, their light spilling softly on the floor inside. Same crescent, same thickness, same opening at the lower left. Paint the floor inside it as smooth violet stone with tiny flat glints.
> 7. The small clusters of violet crystals on the walls: amethysts growing out of the rock, wholly on the rock, above the dark line.
> 8. The thin pale violet lines on the floor: fine veins of crystal in the stone, flat.
>
> The colours: cool indigo and periwinkle blue limestone, a pale periwinkle floor, violet crystals, near black indigo rock outside.

The Caverns 4:

> 6. The landmark is THE GREAT WEB at the top left: a deep black hollow in the flowstone wall, and stretched across it from edge to edge one enormous spider web of thick shining silver silk, with many spokes and sagging rings, beaded with bright dew drops, and a few long silk-wrapped cocoons hanging in it. It gleams faintly cold white against the black. Same place, same size, all of it above the dark line.
> 7. The pale lines on the floor in the middle of the round hollow: old strands of spider silk stuck flat to the stone in the pattern of a web, thin, pale and torn, completely flat, fainter than the web on the wall.
> 8. A few loose strands of silk cross the black chasm at the bottom.
>
> The colours: cold slate grey and blue black basalt, a pale ash grey floor, teal grey moss, near black rock outside. Not violet.

The Lantern Camp:

> This cave is NOT dark: it is a warm, cosy camp lit by many lanterns and a campfire, so the rock glows softly amber and rose where the light falls.
> 6. The landmark is THE LANTERN PILLAR in the middle at the top: a giant old dripstone column from floor to roof, rippled like melted wax, with ropes slung round it and across to the walls, hung with many round glowing paper lanterns in amber, orange and red. Same place, same size, its foot on the dark line.
> 7. At the top left a SHOP STALL set into the rock wall: a small wooden stall with a red and cream striped cloth awning, a wooden counter, swords and a golden helmet on the back wall, a lantern on each side. Nobody stands in it. All of it above the dark line. On the floor before it a flat round red rug with a stitched gold border.
> 8. At the top right a small canvas TENT pitched on a ledge in the rock wall with a lantern inside, a rolled blue blanket beside it, all above the dark line.
> 9. On the floor in the lower middle a CAMPFIRE: a low ring of stones with burning logs and a bright flame, and round it four small flat woven mats lying on the ground. Keep them in the same places.
> 10. Small paper lanterns hang on the walls and on short wooden poles on the rock lip at the bottom, same number, same places.
>
> The colours: warm plum and rose brown limestone, a soft dusty rose floor, olive moss, dark wine coloured rock outside, amber lantern light. Not blue.

The camp's floor, edited:

> 1. The heaps of dark stacked rock slabs are wrong: the one at the left under the shop stall and the red rug, and the one at the right under the tent. There is no rock there and no step: it is flat ground. Remove them completely. Paint the same flat dusty rose cave floor there instead, with the same soft patches, running unbroken from the trail up to the foot of the pink cave wall behind, right up to the bottom edge of the stall's counter on the left and the bottom edge of the tent on the right. The red rug lies flat on that floor.
> 2. The folded pink cave wall on both sides of each of those two bays comes down to meet the floor in a smooth curve, exactly as it does now round the lantern pillar.
> 3. Remove the small loose pebbles on the floor.
> 4. The moss is a little greyer and lower, flat on the stone.

### The Cloudtop 1 to 3, on curves (2 Jan 2027)

One call a map over a canvas drawn by script, and the first good canvas gave the picture that shipped. What the canvas needed:

- A rim of even balls came back as a string of pearls. Puffs of very different sizes, drawn as one shape with one outline, came back
  as cumulus.
- A strong blue floor with wavy lines came back as water. A pale floor with a few flat tufts, and the words "It is NOT water", came
  back as cloud.
- Beams of light over the floor came back as grey bands. Leave light to the game.

The picture's north edge was then stretched down by 31 px, sky and rim with it, where the ground touches the back of the map, so the
rim stands where you stop. The Cloudtop 3 was darkened by 15% afterwards, all but its white drifts and its gold.

The Cloudtop 1, the whole prompt:

> The first picture is a half finished background for a cute 2D hunting game, seen from above at a tilt: a walkable island of cloud, floating very high in the open sky. All of it is still flat vector placeholder art. Finish it as rich hand-painted storybook scenery with thin dark blue outlines on the solid things, soft airbrushed shading and real depth. The second picture only shows the brush and the finish wanted. Nothing of its layout, plants, stones or colours is wanted: the layout and the colours come from the first picture alone.
> Repaint these:
> 1. The white band along the edge of the cloud is its billowing RIM of cumulus cloud. Keep its silhouette and its width. Give it the soft volume of a real painted cumulus: big rounded billows that melt into one another, brilliant warm white where the light from the upper left falls on their tops, cool lavender blue in the folds, soft curled wisps, a faint peach glow here and there. One continuous mass of cloud. No balls, no beads, no pearls, no even row of anything. Its inner foot ends EXACTLY on the thin blue line where the floor begins: no puff lies on the floor.
> 2. The darker blue shapes hanging under the cloud become its shaded UNDERSIDE: deep soft folds of cloud in lavender and slate blue, big masses that taper downward and melt into thin torn wisps, clearly darker than the rim, so the cloud looks thick and heavy and you feel the drop below it.
> 3. Beyond the cloud and through the hole in it is OPEN SKY, seen from a great height: far, far below a calm blue sea with tiny green islands with pale beaches, small drifting white clouds in between, faint sun glitter. At the top of the picture a band of violet blue dusk with small stars and a rosy glow along the far horizon, distant towers of cloud. Hazy, soft, a little out of focus, no outlines, much deeper in colour than the floor, so nobody would ever try to walk there.
> 4. The floor is firm packed CLOUD, in exactly the same very pale powder blue and pale lavender as in the first picture: flat and smooth like fresh snow in soft shade, with faint feathery tufts and gentle mounds of cloud, calm and low in contrast. It is NOT water: no waves, no ripples, no reflections, no stronger blue. It stays far paler than the sky and the sea. Nothing stands on it: no balls of cloud, no rocks, no walls, no steps. No beams of light over it.
> 5. The cream stones are a trail of flat worn slabs of pale moonstone, lying level in the cloud, of different sizes, with soft edges, a faint golden light round them. Same places.
> 6. The bright white patches are deep SOFT CLOUD: a flat drift of loose fluffy cloud like whipped cream seen from above, feathered edges that melt into the floor, low, no outline.
> 7. The little star flowers are low blossoms shaped like stars, in cream, pink and pale gold with slim blue-green leaves, each glowing faintly. Same places, same size. The light blue shapes are PUDDLES of rain lying flat, mirrors of the sky with a few tiny stars in them, no dark outline.
> 8. The landmark is the AIRSHIP moored in the bay at the top: a big old striped airship in coral red and cream with a brass nose cap, red tail fins, a brass propeller, a polished wooden boat hanging under it on ropes with a brass rail and a small cabin and round windows full of warm light, two small lanterns. Its cloth is stitched and patched, softly lit from above and shaded below. Same place, same size. Two ropes go from it to two short wooden mooring posts with brass caps that stand in the rim of the cloud. It hangs in the open air: sky and sea below it.
> 9. Behind the airship a soft RAINBOW rises from the clouds, pale and see-through.
> Everything stays exactly where it is, to the pixel: the blue line between floor and rim, the hole, the trail, the soft patches, the landmark and the framing. No people, no animals except what is listed, no writing, no letters, no numbers, no border.

The Cloudtop 2, where it differs:

> 3. Beyond the cloud and through the hole in it is OPEN SKY, seen from a great height: far, far below a calm sea in soft blue and lilac with tiny green islands with pale beaches, small drifting clouds in between, faint golden glitter of the low sun. At the top of the picture a band of sunset: violet with small stars above, warm rose and peach along the far horizon, distant towers of cloud lit pink. Hazy, soft, a little out of focus, no outlines, much deeper in colour than the floor, so nobody would ever try to walk there.
> 8. The landmark is the WHALE that swims through the sky in the bay on the right: a huge gentle whale made of cloud, its back a soft bank of cumulus billows, its side smooth pale blue, its belly cream with long grooves, one closed smiling eye, a rosy cheek, a flipper, and a wide tail. Majestic and friendly, softly lit from the upper left, shaded below, fine texture of an old story book. Same place, same size, all of it inside the bay: it hangs in the open air with sky and sea all round it, and nothing of it lies on the floor. A few curled wisps of cloud trail from its flipper and tail.

The Cloudtop 3, where it differs (and its rim is "pale silver white with a cold blue edge", with a violet glow):

> 3. Beyond the cloud and through the hole in it is OPEN SKY, seen from a great height: a dark blue storm seen from above: heavy banks of indigo thundercloud far below, lit from inside here and there, soft curtains of rain between them, bright thin forks of lightning where the yellow bolts are, realistic jagged branching lightning with a pale golden glow. At the top of the picture a band of deep violet evening with small stars and a thin mauve glow along the far horizon. Hazy, soft, a little out of focus, no outlines, much deeper in colour than the floor, so nobody would ever try to walk there.
> 8. The hole in the middle is the EYE OF THE STORM: you look down into a great slow whirlpool of indigo and violet cloud, spiral bands that wind in to a brilliant pale golden light deep down in its middle, small sparks of lightning along the bands. It is clearly a deep hole.
> 9. The landmark is the CLOUD CASTLE at the top in the middle: a fairy-tale castle of pale lavender stone that rises out of the clouds behind the rim, tall slim towers with deep blue pointed roofs and gold tips, battlements, warm light in its narrow windows, and a great arched GATE in the middle, two tall blue doors with gold bands and a round golden seal, firmly shut. Elegant, a little mysterious, softly lit from the upper left, with wisps of cloud round its foot. Same place, same size. It stands behind the rim: nothing of it lies on the floor, no steps, no bridge.
