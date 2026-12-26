### Changed
- **A pull request that changes the shared test data is checked in less
  machine time.** Its screens open from a built copy of the app instead of the
  development server.
### Fixed
- **Deleting a Convex file together with its rule in the feature map runs
  every check.** It could leave nothing to run, though some checks call Convex
  functions by name.
