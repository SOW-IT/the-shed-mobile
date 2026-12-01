### Fixed

- Each merge now publishes one over-the-air update, deploys prod Convex once and posts each result to the Google Chat thread once. Every merge used to do all three twice: the merge's own run of the chain stood aside for its release commit, but still started EAS Update and everything after it for that commit. EAS Update also stops, and says why, for a commit an earlier run already published.

### Changed

- A release now deploys prod Convex and bundles the over-the-air update side by side, and publishes the update only once the prod deploy has succeeded. Phones no longer get code before prod has the functions it calls, so a backend change ships in the same pull request as the app code that uses it, and the Backend first check is gone. If the prod deploy fails, nothing is published and the Chat post says the release is not on phones.
