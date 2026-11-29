### Changed
- CI tests each merge to `main` once. The merge's own run now leaves the tests to the run for its `chore(release)` commit (the same code with its version), so `main`'s result arrives in about 12 minutes instead of about 25 and pull requests wait less for runners. A merge that set its own version is still tested itself.
- CI's lint job uses every core of its runner.

### Fixed
- A runner that fails to install Chromium's system packages no longer fails a pull request's web sweep or Verify web: the install is tried up to three times.
