### Fixed

- Phones on the older store build get updates again. The check that runs each update on the older build gave up on the test sign-in after 30 seconds, before the sign-in had finished, so every update was held back from them. It now waits for the sign-in to finish, and gives a screen that hit an error one "Try again" before failing.
- Phones on the older build no longer see an "Update" button that opens an App Store with nothing newer. The latest over-the-air version is raised for a platform only once its older build has been sent the update too.
