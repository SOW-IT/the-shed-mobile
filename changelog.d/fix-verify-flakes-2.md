### Fixed

- **Verify: four Plains checks that failed and then passed on a rerun fail by chance less.**
  - **plains-party** steps each fighter off The Plains 1's arrival spot. Standing there, a snail's bump could knock
    them onto the gate back to the Garden, which took them home while their teammates waited.
  - **plains-group-heal** gets a fresh seeded Mage and friend for each run, so a fourth or fifth run on one backend
    still has HP to heal. It also steps off the arrival spot, and allows for a snail's hit on the friend while the heal
    lands. Both start at 100 HP: the friend had 5, and a snail could fell them before the heal.
  - **plains-flyers** no longer stands still beside a gate, where a bump could leave it stuck or take it off the map. It
    watches the bat longer when it has seen too few turns. It tries again, up to three times, when the Warrior is felled
    or carried off, or when the bird it hits vanishes (why a bird vanishes at the hit still isn't known).
  - **plains-class-moves** waits for the previews' snail pictures before it compares screenshots. A picture that loaded
    after the first one looked like the preview moving.
- **CI: a rerun's Verify web report and sweep screenshots replace the failed attempt's.** Before, each rerun added
  another artifact of the same name, and a download could pick up the failed one.
- **Tests: the contact form's tests no longer call the real email service.** They left their emails sending after the
  test file had closed, which could fail the whole `ci` job with every test passing.
