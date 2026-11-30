### Fixed

- The Hop check's steering parts play on the page's own clock, a frame at a time, so they pass the same on a busy CI runner as on a quiet Mac. Before, a slow runner's long frames turned fixed waits into several times the play they meant, and "letting go stops you" and "holding d moves you right" failed now and then.
- On a core change, the "Verify shard (screens N of …)" jobs no longer run into their 30-minute limit: screens go into up to 8 shards instead of 4.
- The sweep seed stops a `convex import` that hangs after 2 minutes and tries once more, with a message saying so.
