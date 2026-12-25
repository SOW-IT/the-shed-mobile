### Changed
- **Pull requests are checked faster.** The browser checks open a built copy of the app instead of the development server, and an app-wide change opens each screen once.
### Fixed
- **The test data loader can't be pointed at a backend that isn't local.** It reads its settings as the Convex command line does, and refuses when they could mean two backends.
