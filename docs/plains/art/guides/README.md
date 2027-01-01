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

## Stand-ins still to paint

The Gemini image quota ran out on 14 Dec 2026 until about Sun 20 Dec 9am, and Daniel said "Ship stand-ins now". So
these fields are stand-ins drawn from their layouts by `node scripts/plains-field-standins.mjs <map>`
(`scripts/lib/plainsFieldStandIn.mjs`), each where its blocks are, in the flat banded style of the fields they
replaced. Paint each over its guide with the prompt below, cut it to the guide's size, and take it off this list.
The old paintings in `docs/plains/art/field-*.jpg` are the colour references.

- The Highlands 1 (`field-highlands-1.jpg`)
- The Highlands 2 (`field-highlands-2.jpg`)
- The Highlands 3 (`field-highlands-3.jpg`)
- The Outpost (`field-outpost.jpg`)
- The Mountains 1 (`field-mountains-1.jpg`)
- The Mountains 2 (`field-mountains-2.jpg`)
- The Mountains 3 (`field-mountains-3.jpg`)
- The Desert 1 (`field-desert-1.jpg`)
- The Desert 2 (`field-desert-2.jpg`)
- The Desert 3 (`field-desert-3.jpg`)


### The Highlands 1, The Stair

> Paint a game field picture in exactly the style and finish of docs/plains/art/field-ruins-1.jpg: soft flat cartoon
> colours, thin dark outlines, broad horizontal bands of lighter and darker ground, little tufts and a few pebbles,
> low distant scenery along the horizon. Keep the colours of docs/plains/art/field-highlands-1.jpg: fresh bright
> upland green grass in bands, a warm tan dirt road with a darker edge, small yellow and white flowers and purple
> heather tufts, rolling green hills behind the horizon under a pale sky. Paint it over the guide <canvas> and keep
> EXACTLY its composition: the horizon where the light blue sky meets the green, the road exactly where the cream band
> climbs from the left edge, between the two blocks, to the right edge, and a rocky cliff exactly filling each grey
> block: grey layered rock seen from above at the game's tilt, broken ledges and cracks, a lighter top face and a
> darker shadowed foot along its lower edge, filling the block to the picture's edges and never spilling out of it.
> The meadow below the first cliff and the one above the second are open grass. Apart from the cliffs, paint nothing
> that stands up off the ground (no trees, fences, posts, big rocks, buildings, people, animals): the game draws its
> own trees. Nothing in the guide may move, grow or shrink. The purple rings are where the game draws its gates: paint
> plain road under them, no rings. The yellow square is where the game draws a signpost: paint plain ground there, no
> square. Below the guide the canvas is plain filler: carry the ground on down over it. Paint no text. Save it as a
> PNG at <out>, exactly as wide and tall as the canvas. Use Garden classic image generation, one picture. Look at the
> canvas and the two reference pictures first. Do not edit any other file.

### The Highlands 2, The Crossroads

> Paint a game field picture in exactly the style and finish of docs/plains/art/field-ruins-1.jpg: soft flat cartoon
> colours, thin dark outlines, broad horizontal bands of lighter and darker ground, little tufts and a few pebbles,
> low distant scenery along the horizon. Keep the colours of docs/plains/art/field-highlands-2.jpg: fresh bright
> upland green grass in bands, a grey flagstone road with a darker edge, purple heather tufts and a few small stones,
> blue-grey mountains behind the horizon under a pale cloudy sky. Paint it over the guide <canvas> and keep EXACTLY
> its composition: the horizon where the light blue sky meets the green, the roads exactly where the cream bands
> cross, from the left edge to the right edge and from the lookout at the top end down to the bottom edge, and a rocky
> cliff exactly filling each grey block: grey layered rock seen from above at the game's tilt, broken ledges and
> cracks, a lighter top face and a darker shadowed foot along its lower edge, filling the block to the picture's edges
> and never spilling out of it. The four cliffs are rocky tors filling the corners. Apart from the cliffs, paint
> nothing that stands up off the ground (no trees, fences, posts, big rocks, buildings, people, animals): the game
> draws its own trees. Nothing in the guide may move, grow or shrink. The purple rings are where the game draws its
> gates: paint plain road under them, no rings. The yellow square is where the game draws a signpost: paint plain
> ground there, no square. Below the guide the canvas is plain filler: carry the ground on down over it. Paint no
> text. Save it as a PNG at <out>, exactly as wide and tall as the canvas. Use Garden classic image generation, one
> picture. Look at the canvas and the two reference pictures first. Do not edit any other file.

### The Highlands 3, The Bull's Corner

> Paint a game field picture in exactly the style and finish of docs/plains/art/field-ruins-1.jpg: soft flat cartoon
> colours, thin dark outlines, broad horizontal bands of lighter and darker ground, little tufts and a few pebbles,
> low distant scenery along the horizon. Keep the colours of docs/plains/art/field-highlands-3.jpg: dry golden-tan
> pasture grass in bands, a pale sandy dirt road with a darker edge, a few dry grass tufts and pebbles, snow-capped
> grey mountains behind the horizon under a pale sky. Paint it over the guide <canvas> and keep EXACTLY its
> composition: the horizon where the light blue sky meets the ground, the road exactly where the cream band runs from
> the left edge along the top and turns down to the bottom edge, and a rocky cliff exactly filling each grey block:
> grey layered rock seen from above at the game's tilt, broken ledges and cracks, a lighter top face and a darker
> shadowed foot along its lower edge, filling the block to the picture's edges and never spilling out of it. The big
> open L of pasture round it is where the Giant Bull charges: plain open ground. Apart from the cliffs, paint nothing
> that stands up off the ground (no trees, fences, posts, big rocks, buildings, people, animals): the game draws its
> own trees. Nothing in the guide may move, grow or shrink. The purple rings are where the game draws its gates: paint
> plain road under them, no rings. The yellow square is where the game draws a signpost: paint plain ground there, no
> square. Below the guide the canvas is plain filler: carry the ground on down over it. Paint no text. Save it as a
> PNG at <out>, exactly as wide and tall as the canvas. Use Garden classic image generation, one picture. Look at the
> canvas and the two reference pictures first. Do not edit any other file.
### The Outpost

> Paint a game field picture in exactly the style and finish of docs/plains/art/field-ruins-1.jpg. Keep the colours
> of docs/plains/art/field-outpost.jpg: bright meadow green grass in bands with a few small flowers, a warm
> orange-tan dirt road with a darker edge, rolling green hills along the horizon. Paint it over the guide <canvas> and
> keep EXACTLY its composition: the horizon where the light blue sky meets the green, and the roads exactly where the
> cream bands run between the bottom gate, the top gate and the right edge, meeting in the middle. Paint two things
> that the game stands on: a trader's canvas tent with a striped awning, a crate and a barrel, its front at 32% across
> and 53% down the guide, where the game draws Daniel Kim in front of it; and a ring of grey stones round a small
> campfire, centred at 66% across and 79% down, where the game heals you. Apart from those, paint nothing that stands
> up off the ground (no trees, other tents, posts, big rocks, people, animals): the game draws its own trees.
> Nothing in the guide may move, grow or shrink. The purple rings are where the game draws its gates: paint plain
> road or ground under them, no rings. The yellow square is where the game draws a signpost: paint plain ground there,
> no square. Below the guide the canvas is plain filler: carry the ground on down over it. Paint no text. Save it as
> a PNG at <out>, exactly as wide and tall as the canvas. Use Garden classic image generation, one picture. Look at
> the canvas and the two reference pictures first. Do not edit any other file.

### The Mountains 1, The Pass Road

> Paint a game field picture in exactly the style and finish of docs/plains/art/field-ruins-1.jpg. Keep the colours
> of docs/plains/art/field-mountains-1.jpg: cool grey-green grass in bands with a few small pale flowers and grey stones, a dusty pinkish-grey road with a darker edge, grey-green hills with snowy peaks behind the horizon. Paint it over the guide <canvas> and keep EXACTLY its composition: the horizon where the light
> blue sky meets the ground, the road exactly where the cream band zigzags from the left edge across each ledge to the bottom gate, and a band of mountain rock exactly filling each grey block: blue-grey stone in rough ledges and cracks, seen
> from above at the game's tilt, with a little snow lying along its top and scree at its foot, filling the block to
> the picture's edges. Apart from the rock, paint nothing that stands up off the ground (no trees, posts, big
> boulders, people, animals), and no drifts of deep snow on the ground: the game draws its own trees and its own
> deep snow.
> Nothing in the guide may move, grow or shrink. The purple rings are where the game draws its gates: paint plain
> road or ground under them, no rings. The yellow square is where the game draws a signpost: paint plain ground there,
> no square. Below the guide the canvas is plain filler: carry the ground on down over it. Paint no text. Save it as
> a PNG at <out>, exactly as wide and tall as the canvas. Use Garden classic image generation, one picture. Look at
> the canvas and the two reference pictures first. Do not edit any other file.

### The Mountains 2, The Horseshoe

> Paint a game field picture in exactly the style and finish of docs/plains/art/field-ruins-1.jpg. Keep the colours
> of docs/plains/art/field-mountains-2.jpg: pale grey-green grass in bands, thinly snowed, a few grey stones, a pale grey road with a darker edge, grey snowy peaks behind the horizon. Paint it over the guide <canvas> and keep EXACTLY its composition: the horizon where the light
> blue sky meets the ground, the road exactly where the cream band comes down from the top left gate, round under the block and back up to the top right gate, and a band of mountain rock exactly filling each grey block: blue-grey stone in rough ledges and cracks, seen
> from above at the game's tilt, with a little snow lying along its top and scree at its foot, filling the block to
> the picture's edges. Apart from the rock, paint nothing that stands up off the ground (no trees, posts, big
> boulders, people, animals), and no drifts of deep snow on the ground: the game draws its own trees and its own
> deep snow.
> Nothing in the guide may move, grow or shrink. The purple rings are where the game draws its gates: paint plain
> road or ground under them, no rings. The yellow square is where the game draws a signpost: paint plain ground there,
> no square. Below the guide the canvas is plain filler: carry the ground on down over it. Paint no text. Save it as
> a PNG at <out>, exactly as wide and tall as the canvas. Use Garden classic image generation, one picture. Look at
> the canvas and the two reference pictures first. Do not edit any other file.

### The Mountains 3, The Summit Shelf

> Paint a game field picture in exactly the style and finish of docs/plains/art/field-ruins-1.jpg. Keep the colours
> of docs/plains/art/field-mountains-3.jpg: snowy pale grey-white ground in bands, a few grey stones and frosted tufts, a packed white snow road with a blue-grey edge, tall snowy blue-grey peaks behind the horizon. Paint it over the guide <canvas> and keep EXACTLY its composition: the horizon where the light
> blue sky meets the ground, the roads exactly where the cream bands run up the left side from the bottom edge to the top edge and across from the left edge through the gap between the two blocks onto the open ground, and a band of mountain rock exactly filling each grey block: blue-grey stone in rough ledges and cracks, seen
> from above at the game's tilt, with a little snow lying along its top and scree at its foot, filling the block to
> the picture's edges. Apart from the rock, paint nothing that stands up off the ground (no trees, posts, big
> boulders, people, animals), and no drifts of deep snow on the ground: the game draws its own trees and its own
> deep snow.
> Nothing in the guide may move, grow or shrink. The purple rings are where the game draws its gates: paint plain
> road or ground under them, no rings. The yellow square is where the game draws a signpost: paint plain ground there,
> no square. Below the guide the canvas is plain filler: carry the ground on down over it. Paint no text. Save it as
> a PNG at <out>, exactly as wide and tall as the canvas. Use Garden classic image generation, one picture. Look at
> the canvas and the two reference pictures first. Do not edit any other file.

### The Desert 1, The Oasis

> Paint a game field picture in exactly the style and finish of docs/plains/art/field-ruins-1.jpg. Keep the colours
> of docs/plains/art/field-desert-1.jpg: pale golden sand in broad wavy bands, a few small stones and dry tufts, a darker sandy road with a thin dark edge, soft golden dunes behind the horizon under a pale blue sky. Paint it over the guide <canvas> and keep EXACTLY its composition: the horizon where the light
> sky meets the ground, the roads exactly where the cream bands run up from the bottom gate, on to the right edge, and across to the blue oval, and an oasis exactly filling the blue oval: clear
> blue water with a rim of pale stones and a little green at its edge, nothing standing up out of it. Apart from the oasis, paint nothing that stands up off the ground (no trees, cacti, posts, big
> boulders, people, animals): the game draws its own cacti and palms.
> Nothing in the guide may move, grow or shrink. The purple rings are where the game draws its gates: paint plain
> road or ground under them, no rings. The yellow square is where the game draws a signpost: paint plain ground there,
> no square. Below the guide the canvas is plain filler: carry the ground on down over it. Paint no text. Save it as
> a PNG at <out>, exactly as wide and tall as the canvas. Use Garden classic image generation, one picture. Look at
> the canvas and the two reference pictures first. Do not edit any other file.

### The Desert 2, The Canyon

> Paint a game field picture in exactly the style and finish of docs/plains/art/field-ruins-1.jpg. Keep the colours
> of docs/plains/art/field-desert-2.jpg: warm golden sand in broad wavy bands, a few small stones and dry tufts, a darker sandy road with a thin dark edge, golden dunes behind the horizon under a hazy sky. Paint it over the guide <canvas> and keep EXACTLY its composition: the horizon where the light
> sky meets the ground, the roads exactly where the cream bands run from the left edge between the two blocks to the right edge, with a fork down to the bottom gate, and a sandstone mesa exactly filling each brown block: banded red-orange
> rock in flat ledges and cracks, seen from above at the game's tilt, with a lighter flat top along its upper edge and
> rubble at its foot, filling the block to the picture's edges. Apart from the mesas, paint nothing that stands up off the ground (no trees, cacti, posts, big
> boulders, people, animals): the game draws its own cacti and palms.
> Nothing in the guide may move, grow or shrink. The purple rings are where the game draws its gates: paint plain
> road or ground under them, no rings. The yellow square is where the game draws a signpost: paint plain ground there,
> no square. Below the guide the canvas is plain filler: carry the ground on down over it. Paint no text. Save it as
> a PNG at <out>, exactly as wide and tall as the canvas. Use Garden classic image generation, one picture. Look at
> the canvas and the two reference pictures first. Do not edit any other file.

### The Desert 3, The Sink

> Paint a game field picture in exactly the style and finish of docs/plains/art/field-ruins-1.jpg. Keep the colours
> of docs/plains/art/field-desert-3.jpg: deep orange sand in broad wavy bands, a few small stones and dry tufts, a darker orange road with a thin dark edge, orange dunes behind the horizon under a dusky sky. Paint it over the guide <canvas> and keep EXACTLY its composition: the horizon where the light
> sky meets the ground, the roads exactly where the cream bands run in from the left edge and round the ring in the middle, and a sandstone mesa exactly filling each brown block: banded red-orange
> rock in flat ledges and cracks, seen from above at the game's tilt, with a lighter flat top along its upper edge and
> rubble at its foot, filling the block to the picture's edges. Apart from the mesas, paint nothing that stands up off the ground (no trees, cacti, posts, big
> boulders, people, animals): the game draws its own cacti and palms.
> Nothing in the guide may move, grow or shrink. The purple rings are where the game draws its gates: paint plain
> road or ground under them, no rings. The yellow square is where the game draws a signpost: paint plain ground there,
> no square. Below the guide the canvas is plain filler: carry the ground on down over it. Paint no text. Save it as
> a PNG at <out>, exactly as wide and tall as the canvas. Use Garden classic image generation, one picture. Look at
> the canvas and the two reference pictures first. Do not edit any other file.
