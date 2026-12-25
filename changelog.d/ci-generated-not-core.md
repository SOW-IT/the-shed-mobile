### Changed
- **Adding a Convex file no longer runs every check.** The list of functions
  Convex generates (`convex/_generated/api.d.ts`) stopped counting as a change
  to the whole app. The file that was added decides which screens are checked.
