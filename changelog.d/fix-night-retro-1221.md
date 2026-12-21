### Changed
- **Pull requests that add a Plains check wait on fewer jobs.** A new check adds its own test fighter to the seed, and any change to the seed used to run all 133 web checks and open every screen. The plan now compares what the old and new seeds load: when people were only added, it runs the Plains' checks and whatever else the change touches. A seed that changes anything a check already had still runs everything.
- **A release waits for main's own checks.** Prod Convex, the Plains room and the over-the-air update now go out only once the merged commit has passed lint, the typecheck and the unit tests on `main`. If they fail, nothing goes out and Google Chat says so. A release takes about 5 minutes longer.

### Fixed
- **The bat and eagle check and the deep Caverns check stop failing by chance.** The first goes back for a bird that hopped out of the sword's reach, and judges how far off the bat mostly keeps, not its one nearest moment. The second walks to the nearest crab or mole wherever it is, and catches the shield number as it is drawn.
