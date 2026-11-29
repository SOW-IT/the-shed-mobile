### Added
- **The web sweep fails on tap targets under 44×44.** On every screen it opens, CI's web sweep and `verify` measure everything you can tap at phone size (390×844), and a target under 44×44 fails the screen unless `scripts/verify/tap-targets-allow.json` lists it with a reason. The controls that are small today are listed there with a TODO, by component, so only new ones fail.

### Fixed
- **The profile photo's camera button is a 44pt target with a label.** It was a 28pt circle with no name for screen readers. It looks the same.
- **The games' back button is a 44pt target on web** for the games that aren't scaled down to fit (Flap, Hop). It looks the same.
- **Admin's staff cards: the edit and delete buttons have labels** ("Edit Ana", "Delete Ana") for screen readers.
