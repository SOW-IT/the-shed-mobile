### Changed
- **A PR runs only the game tests its change reaches.** The tests that play whole games out ran on every PR, even one that only touched a form. `main` still runs them all.
