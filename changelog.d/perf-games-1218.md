### Changed
- **The arcade games do less work on every frame.** The score bar's back and leaderboard buttons, and its score and best, were drawn again on every frame of a run; now they're drawn again only when something on them changes. On a slow phone that takes about a sixth off what Stack, Swoop and Mystic Man spend each frame.
- **Garden Dash and Crossing work out less on every frame.** Garden Dash looks up which way each stretch of path faces rather than working it out thousands of times a frame, and Crossing reads only the one difficulty setting it needs each step.
