### Fixed

- The top bar's Update button that opens the App Store only shows when the App Store really has a newer version than the one on the phone. Phones on build 64 stop seeing it while the new build waits for Apple's review, as soon as the backend deploys, with no app update needed. The App Store's live version is looked up every hour, so there's nothing to set when a new build goes live (Android still follows the recommended version set by hand).
