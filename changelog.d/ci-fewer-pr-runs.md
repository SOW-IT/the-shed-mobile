### Changed
- **Fewer checks for a small database change.** A pull request whose
  `convex/schema.ts` only adds a table, an optional field, a union member or
  an index now runs the checks of the screens that use those tables, not
  every check. A change that can't be traced still runs everything, and
  `main` still opens every screen after a merge.
