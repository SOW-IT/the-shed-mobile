### Changed
- **The web app loads about a fifth less code before its first screen.** The
  web build now splits shared code by screen and each page loads only what it
  uses, instead of one shared file of 2.8 MB that every page loaded. The home
  page goes from 4.0 MB of JavaScript to 3.3 MB (1,078 KB to 850 KB over the
  wire). The phone apps are unchanged.
- **The games for playing offline load once the app is up**, not before its
  first screen. If the connection drops before they've loaded, a note says so
  with a Try again button, in place of an error.
