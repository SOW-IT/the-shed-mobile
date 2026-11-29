### Added

- Verify compares each before screenshot with its after, pixel by pixel, and judges each pair: the same, changed where the diff reaches (for a person to look at, with a diff image that marks each changed pixel in red), or changed where the diff can't reach, which fails the run. Routes that never render the same twice go in `scripts/verify/visual-noise.json` with a reason.
