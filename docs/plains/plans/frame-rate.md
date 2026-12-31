# The Plains' frame rate: where a big fight's time goes

Target: about 120 frames a second (8.3 ms a frame) in ordinary play, and 80 to 100 (10 to 12.5 ms) at worst in a big
fight, on both the JS and the UI thread, without losing much of the animation. It is a target, not a promise.

## Reading it on a real phone (28 Dec 2026)

Settings, in the World or The Plains, has **Frame rate**, off unless turned on (`FrameRateReadout.tsx`, `src/lib/frameRate.ts`).
It shows on every screen, and **Share** sends one line for each place visited since the app opened.

- **Screen** is the UI thread, which moves things. **Game** is JS, which works out what is in a frame. Either can fall behind alone.
  Frames iOS drops while painting, after both are done, aren't seen: if the numbers are good and it still stutters, that is why.
- **Screen falls in steps.** Reanimated asks iOS for 120, but only for 60 while its own work averages 8 ms a frame or more, and for 30
  from 16 ms (`IOS_DYNAMIC_FRAMERATE_ENABLED`). So 60 can mean just over 8 ms, not 16.
- **Game takes its beat from the screen on an iPhone** (`src/lib/nextFrame.ios.ts`). React Native's own frame loop doesn't ask iOS
  for a rate, and others measured 60 on an iPhone 14 Pro with no work at all (react-native issue #60216). Reanimated's loop asks
  for 120, so each frame is asked for on the UI thread and then run on JS, one at a time. So Game can't go faster than
  Screen. When Game can't hold 80, it takes every second screen, a steady 60, and tries again after 5 seconds, then less often
  (`src/lib/framePacer.ts`). Not yet read on a real iPhone. Android and the web use React Native's loop.
- **Slowest 5%** is the frame time that one frame in twenty is slower than.
- **Work** is how long JS is busy in a frame, from the readout's own turn in it until JS is idle. A phone can reach 120 only with
  this under 8.3 ms. When JS isn't idle before the next frame, the busy time is shared over the frames it ran through. What runs before that turn isn't counted, so restart the app after turning it on: the readout then goes first.
- **Max** is the fastest the screen has gone since the app opened: 120, 90 or 60. On an iPhone with a 120 Hz screen, a max of 60
  means iOS is holding it there, as Low Power Mode does. The app can't ask iOS about Low Power Mode itself without native code.
- **The worst five seconds** in a place is by whichever thread was slower. The first three seconds in a place aren't counted: it is
  still loading.
- A game in the offline screen has no readout: that screen is a window of its own.

## What each thing costs (25 Dec 2026)

A party of ten walking and swinging among 16 monsters, with two fireballs, an arcane orb and a sanctuary. Each row is the
time a frame got shorter when that one thing was hidden, in ms.

| Hidden | The Mountains 3 (lit): JS | UI | The Plains 1: JS | UI |
| --- | --- | --- | --- | --- |
| Nothing (the frame itself) | 27.6 | 24.0 | 25.3 | 21.8 |
| The other nine players | 10.9 or more | 3.0 | 8.6 or more | 3.4 |
| Monsters | 8.2 | 6.0 | 6.1 | 3.0 |
| Skill effects | 4.2 | -0.8 | 4.4 | -1.0 |
| Sword trails | 3.8 | -0.2 | not timed | not timed |
| Scenery | 1.8 | 3.1 | 3.6 | 2.6 |
| All shadows | 1.8 | -1.2 | not timed | not timed |
| Names and HP bars | 0.7 | 0.3 | 2.1 | 0.1 |
| Edge light | -0.2 | -0.7 | not timed | not timed |
| Ten damage numbers **added** | -1.6 | -14.3 | -1.9 | -9.9 |

With all of it hidden, both threads sit at 60 a second (16.7 ms), the simulator's own limit.

## How it was measured

- A release bundle on the iPhone 17 Pro simulator, on the timing page (`e2e-plains-dark`, scene `bench-party-<map>`).
- Each figure comes from the median of three rounds, each started with the Mac at least 45% idle, and kept only if its
  load was under 12. "Nothing hidden" was timed twice on The Mountains 3 and differed by 0.9 ms on JS and 0.2 on the UI
  thread, so a difference under about 1.5 ms may be chance.
- "Or more": JS reached the 60 a second limit, so the real saving may be bigger.
- The HUD isn't on the timing page, so its cost isn't in these figures.
- The simulator can't show more than 60 a second. Only a real iPhone with a 120 Hz screen can show whether 80 to 120 is
  reached.

## Which work costs it (25 Dec 2026)

The same fight on The Mountains 3 with ten damage numbers up all the time, freezing one kind of work at a time (everything
is still on screen). "JS work" is how long JS is busy each frame, which can be shorter than the screen's 16.7 ms. The
damage numbers here are already the cheaper ones, so the first row isn't comparable with the table above.

| Frozen | JS work | JS fps | UI fps |
| --- | --- | --- | --- |
| Nothing | 31.4 ms | 31.6 | 37.5 |
| The other nine players' poses, swings and sword trails | 18.8 ms | 51.2 | 39.9 |
| The other nine players' places | 29.6 ms | 33.4 | 38.6 |
| Monsters' poses | 28.5 ms | 34.6 | 42.5 |
| Monsters' places | 29.5 ms | 33.6 | 40.8 |
| All four | 12.8 ms | 60 | 54.9 |

So redrawing other players' poses in React is the biggest cost by far: 12.6 of 31.4 ms.

## Damage numbers drawn once and moved (kept)

The same fight, medians of three calm rounds. iOS draws a text's letters and shadow again whenever its place in the layout
changes, so each number is now drawn once and the view round it moves.

| | JS work | JS fps | UI fps | UI's slowest 5% |
| --- | --- | --- | --- | --- |
| The Mountains 3, before | 31.7 ms | 31.2 | 25.2 | 88 ms |
| The Mountains 3, after | 33.0 ms | 30.0 | 35.6 | 45 ms |
| The Plains 1, before | 28.9 ms | 34.2 | 30.9 | 63 ms |
| The Plains 1, after | 32.1 ms | 30.8 | 36.8 | 43 ms |

## Sword trails in 16 pieces, not 32

The same fight, medians of three calm rounds (two for The Plains 1, after). The curve strays by about half a point at most;
at four times the size the stripes are slightly wider.

| | JS work | JS's slowest 5% | JS fps | UI fps |
| --- | --- | --- | --- | --- |
| The Mountains 3, before | 32.4 ms | 53.8 ms | 30.5 | 36.0 |
| The Mountains 3, after | 30.7 ms | 48.6 ms | 32.3 | 35.7 |
| The Plains 1, before | 30.3 ms | 51.2 ms | 32.7 | 36.7 |
| The Plains 1, after | 28.1 ms | 43.1 ms | 35.1 | 37.5 |

## The whole branch against `main` (26 Dec 2026)

Everything kept, against `main` at `97715edca`, timed together. Medians of three calm rounds. The party has its ten damage
numbers up; four casting is `bench-raid`, one player and five monsters `bench-duel`.

| | JS work | JS fps | UI fps | UI's slowest 5% |
| --- | --- | --- | --- | --- |
| Party of ten, The Mountains 3, before | 33.9 ms | 29.3 | 29.3 | 81 ms |
| Party of ten, The Mountains 3, after | 29.6 ms | 33.4 | 35.2 | 44 ms |
| Party of ten, The Plains 1, before | 31.3 ms | 31.7 | 37.0 | 55 ms |
| Party of ten, The Plains 1, after | 26.9 ms | 36.6 | 38.8 | 41 ms |
| Four casting, The Mountains 3, before | 17.1 ms | 56.2 | 51.1 | 34 ms |
| Four casting, The Mountains 3, after | 17.3 ms | 54.6 | 49.4 | 36 ms |
| One player, The Plains 1, before | 6.7 ms | 60 | 60 | 17 ms |
| One player, The Plains 1, after | 6.9 ms | 60 | 59.3 | 17 ms |

**Two faults in the timing page, found after these were taken** (CodeRabbit on #1118), in every timing above that has
damage numbers or "JS work":

- The party's damage numbers moved with their monsters, so React drew all ten again every frame, before and after alike.
  Real ones stay where the hit landed. Four casting and one player had no such numbers.
- "JS work" could take in the wait between frames, and later frames. It now leaves such a frame out and counts it as
  `late`.

The party timed again with both fixed, against `main` at `a77e64d02` (2.17.301), medians of five calm rounds. No frame was
late. The Mac was busier than for the table above, a little more so in `main`'s rounds, so compare within this table only.

| | JS work | JS fps | UI fps | UI's slowest 5% |
| --- | --- | --- | --- | --- |
| Party of ten, The Mountains 3, before | 35.9 ms | 27.7 | 26.5 | 86 ms |
| Party of ten, The Mountains 3, after | 28.9 ms | 34.1 | 35.8 | 43 ms |
| Party of ten, The Plains 1, before | 34.2 ms | 29.0 | 33.4 | 57 ms |
| Party of ten, The Plains 1, after | 26.5 ms | 37.1 | 38.5 | 40 ms |

## Lighting The Plains 1 to 3 (26 Dec 2026)

The lit branch against `main` at 2.17.305, medians of three interleaved readings on the iPhone 17 Pro simulator, all at
its 60 frames a second. So these compare how busy the Mac is instead: the app, and `SimMetalHost`, which draws for the
simulator, each in percent of one core.

| | App | Drawing | JS work, mean | JS work, slowest 5% |
| --- | --- | --- | --- | --- |
| 16 monsters and spells, The Plains 1, `main` | 45.1 | 63.2 | 3.90 ms | 5.44 ms |
| 16 monsters and spells, The Plains 1, lit | 50.4 | 61.2 | 4.09 ms | 5.81 ms |
| 16 monsters, no spells, The Plains 1, `main` | 38.7 | 58.4 | 3.20 ms | 4.99 ms |
| 16 monsters, no spells, The Plains 1, lit | 37.8 | 60.3 | 3.05 ms | 4.62 ms |
| Party of ten, The Plains 1, `main` | 73.6 | 73.2 | 6.91 ms | 9.48 ms |
| Party of ten, The Plains 1, lit | 71.6 | 71.3 | 6.28 ms | 8.68 ms |
| 16 monsters and spells, The Mountains 3 (already lit), `main` | 49.5 | 75.3 | 3.98 ms | 5.54 ms |
| 16 monsters and spells, The Mountains 3, this branch | 48.3 | 62.3 | 4.01 ms | 5.76 ms |

Two changes to a lit monster made most of the difference: its edge's two pictures stay in place and take turns to show,
and iOS keeps the lit monster as one flat picture while it moves (`shouldRasterizeIOS`). The second takes about 11 points
off drawing and adds about 2 to the app.

Tried on the lit fight and dropped, as none gained more than chance: one edge picture that changes sides, an edge only on
the 8 brightest monsters (and one beside the fighter visibly lost its edge), light pools worked out 10 times a second or
kept in place, names or
other players kept as flat pictures. With the edge, pools and pollen all off, the fight was still about
2 points above `main`.

**`IOS_SYNCHRONOUSLY_UPDATE_UI_PROPS` in a build of its own, dropped.** This Reanimated setting moves views without a full
layout each frame, but a frame that also writes `zIndex` or a width still does one. So it was timed with the drawing order
written only when it had to change, for everyone (45% of frames) and then only for those close enough to overlap (17%).
Medians of three, The Plains 1 lit, 16 monsters and spells: 49.7 for the app with neither, 49.6 with both. Not worth a
store build.

## A quicker Mac, and what a frame is made of (30 Dec 2026)

Timed on the MacBook, iPhone 17 Pro simulator, release build, at The Caverns 1 unless it says otherwise. It holds 60 a second everywhere, so
these compare JS work a frame. Medians of two or three rounds, alternating which build went first. The Mac was often busy,
so each change was also checked by how many instructions the whole app ran a frame, which repeats to within 1 or 2% however
busy the Mac is (`proc_pid_rusage`). Don't compare these with the tables above: that was a slower Mac.

A party of ten has about 100 views redrawn a frame. JS's time, from `sample`:

- about a fifth is React Native taking in React's changes, half of that Reanimated placing every animated view again;
- about a sixth was handing places and poses to the UI thread;
- most of the rest is Hermes running React.

So one React change in a frame costs much of what thirty do: in the walk, where only your own fighter is redrawn, a frame
with a redraw takes about 3 ms and one without under 1 ms.

| Kept | Where | JS work before | After |
| --- | --- | --- | --- |
| Flat shapes straight to the native view (#1248) | Garden Dash, top speed | 9.7 ms | 6.7 ms |
| Characters straight to the native view (#1268) | Party of ten | 6.63 ms | 6.33 ms |
| | Four casting | 6.06 ms | 5.87 ms |
| Garden Dash's corners worked out once (#1269) | Garden Dash, top speed | 6.62 ms | 6.42 ms |
| A frame's places and poses handed over in one call (#1271) | Party of ten | 6.20 ms | 5.80 ms |
| | Four casting | 5.74 ms | 5.47 ms |

### React draws at most 60 times a second

`useFrame` skips a frame that comes less than 10 ms after the last one drawn, so it draws every frame at 60 or 90 Hz and every
second one at 120. `useDrawn` isn't held back: monsters, players, the ground and damage numbers move on every frame. A frame is
never skipped when a monster, player or effect has come or gone, so nothing vanishes a frame before what replaces it.
Anything placed by the moving camera must use `useEveryFrame` or sit in a layer that slides. Spells used to be placed by the
camera, and now slide with the ground.

The simulator can't show 120, so the timing page's clock was run at half speed: each frame then moves the fight on by 8.3 ms, as at 120.

| At 120 Hz | JS work a frame, before | After |
| --- | --- | --- |
| Party of ten, boss, spells | 5.19 ms | 3.58 ms |
| Four casting | 5.49 ms | 3.45 ms |
| One player, 16 monsters, spells | 3.89 ms | 2.57 ms |
| Walking | 3.22 ms | 1.82 ms |

That is an average. A frame that is drawn costs as much as before (the slowest 5% stay at about 7.7 ms in the party), and the one after it
costs little.

### Tried and dropped on 30 Dec

- **Monsters, HP bars and skill effects straight to the native view too:** no difference beyond chance on top of the characters
  (party 6.33 ms with and without).
- **A skill's big pictures (`GrandFx`) kept still inside a plain view that moves,** so React leaves each `Image` alone: 6.14 against 6.19 ms in the
  party, 5.69 against 5.72 with four casting. Chance.
- **Places packed into one block of numbers:** 5.90 and 5.49 ms, against 5.80 and 5.47 for simply sending them in one call.
- **Only your own fighter's pose at 60 a second:** 30% off a walk but only 2 to 7% off a fight. Holding back all of React's drawing replaced it.
- **Already done, though earlier notes list them as open:** other players off the screen are skipped, EXP, heal and loot texts move
  by transform, and six or more others are posed 15 times a second. All three came with #1119.
- **Snakes and Doubles** reach about 10 ms only on the frame where the snake steps or the tiles move. From the code, between steps JS is nearly idle and
  the native driver does the moving, so no motion waits for it. Left alone.

## Tried and dropped

- **Other players drawn once, their limbs moved by Reanimated** (some 20 moving views each): JS work rose from 33.9 to
  44.9 ms on The Mountains 3 and from 31.5 to 41.7 on The Plains 1, and the UI thread fell from about 36 to 23 frames a
  second on both. Many small moving views cost more than React drawing them again; fewer views a player is the way.
- **Monsters changing pose in turns, not all on one frame:** no difference beyond chance on either thread.
- **Shadows, feet and arms drawn on Skia canvases:** JS gained 4 to 7 frames a second, but the UI thread fell from about
  40 to 12 (The Mountains 3) and 18 (The Plains 1). Some twenty small canvases a frame were too many.
- **Arms and sleeves as one shape with a border, not a dark shape behind a coloured one:** half the views, but iOS draws a
  border's outer edge on a tilted view as a staircase, which shows on every raised arm. Not timed.
- **All the other players on one Skia canvas**, painted from their own views, with names and HP still views. JS gained,
  but the UI thread fell far below what it gives today. Medians of three calm rounds, all nine painted in each:

  | | JS work | JS fps | UI fps |
  | --- | --- | --- | --- |
  | The Mountains 3, views | 32.1 ms | 30.9 | 34.0 |
  | The Mountains 3, canvas | 22.6 ms | 43.1 | 19.3 |
  | The Plains 1, views | 28.0 ms | 35.3 | 37.1 |
  | The Plains 1, canvas | 18.6 ms | 52.3 | 24.2 |

  A canvas is also at one depth, so it put players behind monsters they should be in front of. Only the simulator has
  drawn it: a real iPhone may draw Skia faster, and hasn't been tried. Not in the app; the code is kept on the Mac mini as
  `~/agent-ops/queue/resume-plains-fewer-mobs-files/canvas/speed-dropped-canvas.patch`.
- **Why Skia slows the screen while JS speeds up**, from its iOS code: a canvas draws on the main thread, the one that
  puts frames on the screen. Each new picture there waits for a free buffer, clears the whole canvas, draws every shape
  again and sends it off (`RNSkMetalCanvasProvider.mm`, `MetalWindowContext.mm`). So the work leaves JS for the thread that
  was already behind, and a faster JS sends it more pictures. How much is waiting and how much drawing isn't measured.
- **A canvas can't call a component to learn what it draws.** The app is built with the React Compiler, which puts a hook
  in every component, so a call from outside React throws. Tests aren't built with it and pass.
- **Fewer effects from other players in a crowd**: their sword trails cut to the 60% nearest the blade in 8 pieces, about
  half as many flying bits in their skills, no ring of lights round their big landings, smaller fireball bursts. Every ring,
  mark and crack stayed. It looked much the same and saved nothing beyond chance. Medians of three calm rounds, ten players:

  | | JS work | JS fps | UI fps |
  | --- | --- | --- | --- |
  | The Mountains 3, nine others casting: whole | 29.0 ms | 34.0 | 37.7 |
  | The same, fewer | 27.1 ms | 36.2 | 39.8 |
  | The Plains 1, nine others casting: whole | 26.3 ms | 37.3 | 41.7 |
  | The same, fewer | 26.6 ms | 37.0 | 39.0 |
  | The Mountains 3, all with swords: whole | 30.2 ms | 32.7 | 36.6 |
  | The same, fewer | 30.3 ms | 32.7 | 34.5 |

  The 4 ms that hiding "skill effects" saved earlier was four spells of your own: that scene has none of anyone else's.
