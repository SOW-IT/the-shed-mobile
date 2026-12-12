### Fixed

- **Verify: three Plains checks that failed and then passed on a rerun fail by chance less.**
  - **plains-party** steps each fighter off The Plains 1's arrival spot. Standing there, a snail's bump could knock
    them onto the gate back to the Garden, which took them home while their teammates waited.
  - **plains-group-heal** gets a fresh seeded Mage and friend for each run, so a fourth or fifth run on one backend
    still has HP to heal. It also steps off the arrival spot, and allows for a snail's hit on the friend while the heal
    lands.
  - **plains-flyers** goes for another bird, up to three tries, when the one it hits vanishes instead of taking off or
    circling. Its other chance failures (too few turns seen, no eagle about, the Warrior felled) are still open.
- **CI: a rerun's Verify web report and sweep screenshots replace the failed attempt's.** Before, each rerun added
  another artifact of the same name, and a download could pick up the failed one.
