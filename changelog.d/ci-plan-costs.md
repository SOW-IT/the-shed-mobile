### Changed
- **A pull request that changes the shared test data is checked in less
  machine time.** Its screens open from a built copy of the app instead of the
  development server.
### Fixed
- **Deleting a Convex file always runs every check.** It could leave nothing
  to run when its rule went in the same pull request, though some checks call
  Convex functions by name.
