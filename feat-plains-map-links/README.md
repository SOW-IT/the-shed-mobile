# verify: scoped, passed

Commit ffc20034c2 on feat/plains-map-links, against origin/main at 78c55b7.

- because plains: assets/images/plains/world-map.png
- because plains: shared/plains.ts
- because world: shared/world.ts
- because plains: src/world/plains/worldMapLayout.ts

| Step | Result | Time | Detail |
| --- | --- | --- | --- |
| base tree | ✔ pass | 0s |  |
| native fingerprint | ✔ pass | 3s | unchanged on iOS and Android: over-the-air updates reach current builds |
| lint | ✔ pass | 136s |  |
| unused code (knip) | ✔ pass | 7s |  |
| typecheck | ✔ pass | 28s |  |
| related unit tests | ✔ pass | 35s | 4549 passed \| 1 skipped (4550) |
| ports | ✔ pass | 1s | convex :3272, convexSite :3273, plainsRoom :8795, plainsInspector :9330, metro :8092, maestroDriver :22187 |
| before: local backend | ✔ pass | 35s | before functions on :3272, Plains room on :8795 |
| before: simulator lock | ✔ pass | 0s | free, taken at once |
| before: iOS reset | ✔ pass | 2s |  |
| before: iOS | ✔ pass | 726s | 26 screenshots; still moving after 10 frames: admin-world, admin-world_sheet_poke, admin-world_sheet_arcade, admin-world_preview_chat_older, admin-world_preview_chat_start, admin-world_preview_arcade_crowd, admin-world_preview_garden_table; checks passed: plains-outpost |
| after: local backend | ✔ pass | 36s | after functions on :3272, Plains room on :8795 |
| after: simulator lock | ✔ pass | 0s | free, taken at once |
| after: iOS reset | ✔ pass | 2s |  |
| after: iOS | ✔ pass | 717s | 26 screenshots; still moving after 10 frames: admin-world, admin-world_sheet_poke, admin-world_sheet_arcade, admin-world_preview_chat_older, admin-world_preview_chat_start, admin-world_preview_arcade_crowd, admin-world_preview_garden_table; checks passed: plains-outpost |
| visual diff | ✔ pass | 9s | 22 of 26 screens the same; changed where the diff reaches: ios admin-games_chase 22.89%, ios admin-games_doubles 1.83%, ios admin-games_hop 83.06%, ios admin-world 0.13% |

| Check | Platform | Phase | Verdict | Runs | Slowest |
| --- | --- | --- | --- | --- | --- |
| plains-outpost | ios | before | pass | ✔ | 167s |
| plains-outpost | ios | after | pass | ✔ | 156s |

Before and after compared pixel by pixel: 22 of 26 screens the same.

| Screen | Verdict | Pixels changed | Diff |
| --- | --- | --- | --- |
| ios `admin-games_chase` | changed (the diff reaches it) | 22.89% | `diff/ios/admin-games_chase.png` |
| ios `admin-games_doubles` | changed (the diff reaches it) | 1.83% | `diff/ios/admin-games_doubles.png` |
| ios `admin-games_hop` | changed (the diff reaches it) | 83.06% | `diff/ios/admin-games_hop.png` |
| ios `admin-world` | changed (the diff reaches it) | 0.13% | `diff/ios/admin-world.png` |

Disk given back:

- before: removed 0 bytes of Maestro's temp files (xcodebuild output)
- after: removed 0 bytes of Maestro's temp files (xcodebuild output)

## Screenshots

| Screen | Before | After | Changed pixels |
| --- | --- | --- | --- |
| ios `admin-games` | <img src="before/ios/admin-games.png" width="260"> | <img src="after/ios/admin-games.png" width="260"> |  |
| ios `admin-games_chase` | <img src="before/ios/admin-games_chase.png" width="260"> | <img src="after/ios/admin-games_chase.png" width="260"> | <img src="diff/ios/admin-games_chase.png" width="260"> |
| ios `admin-games_crossing` | <img src="before/ios/admin-games_crossing.png" width="260"> | <img src="after/ios/admin-games_crossing.png" width="260"> |  |
| ios `admin-games_doubles` | <img src="before/ios/admin-games_doubles.png" width="260"> | <img src="after/ios/admin-games_doubles.png" width="260"> | <img src="diff/ios/admin-games_doubles.png" width="260"> |
| ios `admin-games_flappy` | <img src="before/ios/admin-games_flappy.png" width="260"> | <img src="after/ios/admin-games_flappy.png" width="260"> |  |
| ios `admin-games_glider` | <img src="before/ios/admin-games_glider.png" width="260"> | <img src="after/ios/admin-games_glider.png" width="260"> |  |
| ios `admin-games_hop` | <img src="before/ios/admin-games_hop.png" width="260"> | <img src="after/ios/admin-games_hop.png" width="260"> | <img src="diff/ios/admin-games_hop.png" width="260"> |
| ios `admin-games_runner` | <img src="before/ios/admin-games_runner.png" width="260"> | <img src="after/ios/admin-games_runner.png" width="260"> |  |
| ios `admin-games_slicer` | <img src="before/ios/admin-games_slicer.png" width="260"> | <img src="after/ios/admin-games_slicer.png" width="260"> |  |
| ios `admin-games_snakes` | <img src="before/ios/admin-games_snakes.png" width="260"> | <img src="after/ios/admin-games_snakes.png" width="260"> |  |
| ios `admin-games_stack` | <img src="before/ios/admin-games_stack.png" width="260"> | <img src="after/ios/admin-games_stack.png" width="260"> |  |
| ios `admin-org` | <img src="before/ios/admin-org.png" width="260"> | <img src="after/ios/admin-org.png" width="260"> |  |
| ios `admin-root` | <img src="before/ios/admin-root.png" width="260"> | <img src="after/ios/admin-root.png" width="260"> |  |
| ios `admin-world` | <img src="before/ios/admin-world.png" width="260"> | <img src="after/ios/admin-world.png" width="260"> | <img src="diff/ios/admin-world.png" width="260"> |
| ios `admin-world_calendar` | <img src="before/ios/admin-world_calendar.png" width="260"> | <img src="after/ios/admin-world_calendar.png" width="260"> |  |
| ios `admin-world_devotionals` | <img src="before/ios/admin-world_devotionals.png" width="260"> | <img src="after/ios/admin-world_devotionals.png" width="260"> |  |
| ios `admin-world_praise` | <img src="before/ios/admin-world_praise.png" width="260"> | <img src="after/ios/admin-world_praise.png" width="260"> |  |
| ios `admin-world_preview_arcade_crowd` | <img src="before/ios/admin-world_preview_arcade_crowd.png" width="260"> | <img src="after/ios/admin-world_preview_arcade_crowd.png" width="260"> | <img src="diff/ios/admin-world_preview_arcade_crowd.png" width="260"> |
| ios `admin-world_preview_chat_older` | <img src="before/ios/admin-world_preview_chat_older.png" width="260"> | <img src="after/ios/admin-world_preview_chat_older.png" width="260"> | <img src="diff/ios/admin-world_preview_chat_older.png" width="260"> |
| ios `admin-world_preview_chat_start` | <img src="before/ios/admin-world_preview_chat_start.png" width="260"> | <img src="after/ios/admin-world_preview_chat_start.png" width="260"> | <img src="diff/ios/admin-world_preview_chat_start.png" width="260"> |
| ios `admin-world_preview_garden_table` | <img src="before/ios/admin-world_preview_garden_table.png" width="260"> | <img src="after/ios/admin-world_preview_garden_table.png" width="260"> | <img src="diff/ios/admin-world_preview_garden_table.png" width="260"> |
| ios `admin-world_sheet_arcade` | <img src="before/ios/admin-world_sheet_arcade.png" width="260"> | <img src="after/ios/admin-world_sheet_arcade.png" width="260"> | <img src="diff/ios/admin-world_sheet_arcade.png" width="260"> |
| ios `admin-world_sheet_character` | <img src="before/ios/admin-world_sheet_character.png" width="260"> | <img src="after/ios/admin-world_sheet_character.png" width="260"> |  |
| ios `admin-world_sheet_poke` | <img src="before/ios/admin-world_sheet_poke.png" width="260"> | <img src="after/ios/admin-world_sheet_poke.png" width="260"> |  |
| ios `out-org` | <img src="before/ios/out-org.png" width="260"> | <img src="after/ios/out-org.png" width="260"> |  |
| ios `out-root` | <img src="before/ios/out-root.png" width="260"> | <img src="after/ios/out-root.png" width="260"> |  |
