### Fixed

- "Backend first" checks what a PR adds against main as it is now, not main as it was when the PR opened. Before, a backend-first pair that landed on main in the meantime (Slicer's score value, say) failed every open PR whose checkout included it, as it did on #672.
