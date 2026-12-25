### Changed
- **Adding a Convex file no longer runs every check.** The files Convex
  generates (`convex/_generated/`) stopped counting as a change to the whole
  app. The file that was added decides which screens are checked.
