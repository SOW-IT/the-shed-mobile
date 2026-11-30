### Fixed

- The Hop check's steering parts play on the page's own clock, a frame at a time, so they pass the same on a busy CI runner as on a quiet Mac. Before, a slow runner's long frames turned fixed waits into several times the play they meant, and "letting go stops you" and "holding d moves you right" failed now and then.
- On a core change, the "Verify shard (screens N of …)" jobs no longer run into their 30-minute limit: screens go into up to 6 shards instead of 4.
- The sweep seed stops a `convex import` that hangs after 2 minutes and tries once more, with a message saying so.
- The Crossing check counts a coin picked up on its first hops. Before, a coin on row 2 (about one run in five) scored 4 where it wanted 2, and its wait outlasted the seven idle seconds that end a run, so every later step failed.
- The Hop check's touch-screen steering is three short pieces, each on a run of its own, and a piece whose every try falls off says so. Before, one long piece fell off in all three tries about one run in three and reported the fallen run's readings as broken steering.
- The Hop check seeds the page's `Math.random`, so its runs have the same platforms every time. With the clock stepped as well, it plays out the same on every machine. Before, a random layout made a steering piece fall off in all three tries about one run in ten.
