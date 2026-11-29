# verify: scoped

- because --only world

| Step | Result | Time | Detail |
| --- | --- | --- | --- |
| base tree | ✔ pass | 0s |  |
| native fingerprint | ✔ pass | 4s | unchanged on iOS and Android: over-the-air updates reach current builds |
| lint | ✔ pass | 97s |  |
| unused code (knip) | ✔ pass | 6s |  |
| typecheck | ✔ pass | 25s |  |
| ports | ✔ pass | 0s | convex :3270, convexSite :3271, metro :8092 |
| after: local backend | ✔ pass | 22s | after functions on :3270 |
| after: simulator lock | ✔ pass | 0s | free, taken at once |
| after: iOS reset | ✔ pass | 2s |  |
| after: iOS | ✔ pass | 1592s | 16 screenshots; still moving after 10 frames: admin-world, admin-world_sheet_poke, admin-world_sheet_arcade; checks passed: chapel-pews, arcade-podium, backyard-chat, outfits, eye-shapes, character-camera, mahjong, home-furniture |

## Screenshots

| Screen | Before | After |
| --- | --- | --- |
| ios `admin-games` | (none) | <img src="after/ios/admin-games.png" width="260"> |
| ios `admin-games_flappy` | (none) | <img src="after/ios/admin-games_flappy.png" width="260"> |
| ios `admin-games_glider` | (none) | <img src="after/ios/admin-games_glider.png" width="260"> |
| ios `admin-games_hop` | (none) | <img src="after/ios/admin-games_hop.png" width="260"> |
| ios `admin-games_runner` | (none) | <img src="after/ios/admin-games_runner.png" width="260"> |
| ios `admin-org` | (none) | <img src="after/ios/admin-org.png" width="260"> |
| ios `admin-root` | (none) | <img src="after/ios/admin-root.png" width="260"> |
| ios `admin-world` | (none) | <img src="after/ios/admin-world.png" width="260"> |
| ios `admin-world_calendar` | (none) | <img src="after/ios/admin-world_calendar.png" width="260"> |
| ios `admin-world_devotionals` | (none) | <img src="after/ios/admin-world_devotionals.png" width="260"> |
| ios `admin-world_praise` | (none) | <img src="after/ios/admin-world_praise.png" width="260"> |
| ios `admin-world_sheet_arcade` | (none) | <img src="after/ios/admin-world_sheet_arcade.png" width="260"> |
| ios `admin-world_sheet_character` | (none) | <img src="after/ios/admin-world_sheet_character.png" width="260"> |
| ios `admin-world_sheet_poke` | (none) | <img src="after/ios/admin-world_sheet_poke.png" width="260"> |
| ios `out-org` | (none) | <img src="after/ios/out-org.png" width="260"> |
| ios `out-root` | (none) | <img src="after/ios/out-root.png" width="260"> |
