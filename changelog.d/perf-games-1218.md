### Changed
- The arcade games do less work each frame: the score bar's buttons and numbers are drawn again only when the score changes, not on every frame.
- Garden Dash and Crossing work out less on every frame: Garden Dash looks up the way each path faces instead of computing it, and Crossing reads only the one setting it needs.
