### Changed
- **The screen checks open a slow screen twice before calling it broken.** For developers: the first full run on
  `main` failed because one correct screen took over 15 seconds on a slow machine. At most three screens a
  run get a second try, and the last line names them.
