### Fixed
- **One failed iOS check no longer fails every check after it.** verify reopens the app (signed in, on the Games list) after a check fails, so the next check starts clean. In the native release's full iOS passes on 1 Dec a single failure was followed by up to 15 more.
- **CI's Chromium install no longer waits on a slow Ubuntu mirror.** The fonts it installs are cached between runs, a stalled download is retried within the step's time limit, and apt gives up on a stalled connection after 20 seconds. 11 of 760 installs on 30 Nov to 1 Dec ran out of time, one of them on main.
