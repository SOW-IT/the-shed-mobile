# verify: scoped, passed

Commit 37dd4c2e8a on feat/farm-animals-collect, against origin/main at 825510c.

- because --only world

| Step | Result | Time | Detail |
| --- | --- | --- | --- |
| base tree | ✔ pass | 0s |  |
| ports | ✔ pass | 0s | convex :3272, convexSite :3273, metro :8092, maestroDriver :22187 |
| after: local backend | ✔ pass | 28s | after functions on :3272 |
| after: simulator lock | ✔ pass | 0s | free, taken at once |
| after: iOS reset | ✔ pass | 2s |  |
| after: iOS | ✔ pass | 820s | 24 screenshots; still moving after 10 frames: admin-world, admin-world_sheet_poke, admin-world_sheet_arcade, admin-world_preview_chat_older, admin-world_preview_chat_start, admin-world_preview_arcade_crowd, admin-world_preview_garden_table; checks passed: farm-animals |

| Check | Platform | Phase | Verdict | Runs | Slowest |
| --- | --- | --- | --- | --- | --- |
| farm-animals | ios | after | pass | ✔ | 156s |

Disk given back:

- after: removed 0 bytes of Maestro's temp files (xcodebuild output)

## Screenshots

| Screen | Before | After | Changed pixels |
| --- | --- | --- | --- |
| ios `admin-games` | (none) | <img src="after/ios/admin-games.png" width="260"> |  |
| ios `admin-games_chase` | (none) | <img src="after/ios/admin-games_chase.png" width="260"> |  |
| ios `admin-games_crossing` | (none) | <img src="after/ios/admin-games_crossing.png" width="260"> |  |
| ios `admin-games_flappy` | (none) | <img src="after/ios/admin-games_flappy.png" width="260"> |  |
| ios `admin-games_glider` | (none) | <img src="after/ios/admin-games_glider.png" width="260"> |  |
| ios `admin-games_hop` | (none) | <img src="after/ios/admin-games_hop.png" width="260"> |  |
| ios `admin-games_runner` | (none) | <img src="after/ios/admin-games_runner.png" width="260"> |  |
| ios `admin-games_slicer` | (none) | <img src="after/ios/admin-games_slicer.png" width="260"> |  |
| ios `admin-games_snakes` | (none) | <img src="after/ios/admin-games_snakes.png" width="260"> |  |
| ios `admin-org` | (none) | <img src="after/ios/admin-org.png" width="260"> |  |
| ios `admin-root` | (none) | <img src="after/ios/admin-root.png" width="260"> |  |
| ios `admin-world` | (none) | <img src="after/ios/admin-world.png" width="260"> |  |
| ios `admin-world_calendar` | (none) | <img src="after/ios/admin-world_calendar.png" width="260"> |  |
| ios `admin-world_devotionals` | (none) | <img src="after/ios/admin-world_devotionals.png" width="260"> |  |
| ios `admin-world_praise` | (none) | <img src="after/ios/admin-world_praise.png" width="260"> |  |
| ios `admin-world_preview_arcade_crowd` | (none) | <img src="after/ios/admin-world_preview_arcade_crowd.png" width="260"> |  |
| ios `admin-world_preview_chat_older` | (none) | <img src="after/ios/admin-world_preview_chat_older.png" width="260"> |  |
| ios `admin-world_preview_chat_start` | (none) | <img src="after/ios/admin-world_preview_chat_start.png" width="260"> |  |
| ios `admin-world_preview_garden_table` | (none) | <img src="after/ios/admin-world_preview_garden_table.png" width="260"> |  |
| ios `admin-world_sheet_arcade` | (none) | <img src="after/ios/admin-world_sheet_arcade.png" width="260"> |  |
| ios `admin-world_sheet_character` | (none) | <img src="after/ios/admin-world_sheet_character.png" width="260"> |  |
| ios `admin-world_sheet_poke` | (none) | <img src="after/ios/admin-world_sheet_poke.png" width="260"> |  |
| ios `out-org` | (none) | <img src="after/ios/out-org.png" width="260"> |  |
| ios `out-root` | (none) | <img src="after/ios/out-root.png" width="260"> |  |
