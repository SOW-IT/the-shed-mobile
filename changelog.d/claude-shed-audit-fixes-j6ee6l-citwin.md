### Changed
- Browser checks on a pull request start sooner: each job builds the app from a cache that `main` saves once a day, and copies its test backend for the second set of checks instead of filling it again.
