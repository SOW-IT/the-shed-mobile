### Added

- A minimum store build for iOS and Android: an install from an older store build than the minimum gets the full-screen "Update The SHED" blocker with a button to its store, whatever its over-the-air version. On iOS it waits until the App Store has that build live; on Android it counts from when it's set. Apps now report their store build, and `appInstalls:installsByBuild` counts the last 30 days' installs per build before a minimum is set (README, "Forcing phones onto a new store build").
