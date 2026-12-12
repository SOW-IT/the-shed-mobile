### Fixed

- **Verify on iPhone no longer carries on signed out after a failed check.**
  The app is restarted after a failure, and it was signed in while still
  starting, so the sign-in didn't always last: 2 of 9 restarts left it signed
  out, and a later check failed instead, such as the leaderboard's "You:
  31st". It now signs in once the app has loaded, checks that it worked, and
  says so if it didn't.
