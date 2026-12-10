# verify: scoped, failed

Commit 192e73ac23 on feat/plains-map-links, against origin/main at 78c55b7.

- because plains: assets/images/plains/world-map.png
- because plains: shared/plains.ts
- because world: shared/world.ts
- because plains: src/world/plains/worldMapLayout.ts

| Step | Result | Time | Detail |
| --- | --- | --- | --- |
| base tree | ✔ pass | 1s |  |
| native fingerprint | ✔ pass | 4s | unchanged on iOS and Android: over-the-air updates reach current builds |
| lint | ✔ pass | 158s |  |
| unused code (knip) | ✔ pass | 10s |  |
| typecheck | ✔ pass | 51s |  |
| related unit tests | ✔ pass | 39s | 4549 passed \| 1 skipped (4550) |
| ports | ✔ pass | 0s | convex :3272, convexSite :3273, plainsRoom :8795, plainsInspector :9330, web :8193 |
| Playwright Chromium | ✔ pass | 1s |  |
| before: local backend | ✔ pass | 36s | before functions on :3272, Plains room on :8795 |
| before: web | ⚠ warning | 496s | 48 screens, 0 broken, still moving: admin-world, admin-world_sheet_poke, admin-world_sheet_arcade, admin-world_preview_chat_older, admin-world_preview_chat_start, admin-world_preview_arcade_crowd, admin-world_preview_garden_table.; checks passed: plains-quest-maps; 4 of 5 checks failed: world-map-zoom, plains-ruins, plains-mountains, plains-outpost world-map-zoom: ✘ the map opens at today's framing, scale 1 on a 375 high screen (got 0.94) plains-ruins: ✘ The Ruins 3's only gate goes back to The Ruins 2 plains-mountains: ✘ TimeoutError: locator.waitFor: Timeout 60000ms exceeded. (waiting for getByTestId('plains-minimap-portal-desert1'), at plains-mountains.web.mjs:238) plains-outpost: ✘ TimeoutError: locator.waitFor: Timeout 60000ms exceeded. (waiting for getByTestId('plains-minimap-portal-mountains1'), at plains-outpost.web.mjs:289) |
| after: local backend | ✔ pass | 35s | after functions on :3272, Plains room on :8795 |
| after: web | ✔ pass | 531s | 48 screens, 0 broken, still moving: admin-world, admin-world_sheet_poke, admin-world_sheet_arcade, admin-world_preview_chat_older, admin-world_preview_chat_start, admin-world_preview_arcade_crowd, admin-world_preview_garden_table.; checks passed: world-map-zoom, plains-quest-maps, plains-ruins, plains-mountains, plains-outpost |
| visual diff | ✔ pass | 2s | 41 of 48 screens the same; changed where the diff reaches: web admin-games_doubles 3.41%, web admin-world_preview_arcade_crowd 0.93%, web admin-world_preview_chat_older 2.11%, web admin-world_preview_chat_start 2.98%, web admin-world_preview_garden_table 0.34%, web admin-world_sheet_arcade 0.13%, web out-games_doubles 3.49% |

| Check | Platform | Phase | Verdict | Runs | Slowest |
| --- | --- | --- | --- | --- | --- |
| world-map-zoom | web | before | fail | ✘ | 7s |
| plains-quest-maps | web | before | pass | ✔ | 15s |
| plains-ruins | web | before | fail | ✘ | 54s |
| plains-mountains | web | before | fail | ✘ | 90s |
| plains-outpost | web | before | fail | ✘ | 69s |
| world-map-zoom | web | after | pass | ✔ | 9s |
| plains-quest-maps | web | after | pass | ✔ | 17s |
| plains-ruins | web | after | pass | ✔ | 54s |
| plains-mountains | web | after | pass | ✔ | 63s |
| plains-outpost | web | after | pass | ✔ | 71s |

Why checks failed:

- world-map-zoom: ✘ the map opens at today's framing, scale 1 on a 375 high screen (got 0.94)
- plains-ruins: ✘ The Ruins 3's only gate goes back to The Ruins 2
- plains-mountains: ✘ TimeoutError: locator.waitFor: Timeout 60000ms exceeded. (waiting for getByTestId('plains-minimap-portal-desert1'), at plains-mountains.web.mjs:238)
- plains-outpost: ✘ TimeoutError: locator.waitFor: Timeout 60000ms exceeded. (waiting for getByTestId('plains-minimap-portal-mountains1'), at plains-outpost.web.mjs:289)

Before and after compared pixel by pixel: 41 of 48 screens the same.

| Screen | Verdict | Pixels changed | Diff |
| --- | --- | --- | --- |
| web `admin-games_doubles` | changed (the diff reaches it) | 3.41% | `diff/web/admin-games_doubles.png` |
| web `admin-world_preview_arcade_crowd` | changed (the diff reaches it) | 0.93% | `diff/web/admin-world_preview_arcade_crowd.png` |
| web `admin-world_preview_chat_older` | changed (the diff reaches it) | 2.11% | `diff/web/admin-world_preview_chat_older.png` |
| web `admin-world_preview_chat_start` | changed (the diff reaches it) | 2.98% | `diff/web/admin-world_preview_chat_start.png` |
| web `admin-world_preview_garden_table` | changed (the diff reaches it) | 0.34% | `diff/web/admin-world_preview_garden_table.png` |
| web `admin-world_sheet_arcade` | changed (the diff reaches it) | 0.13% | `diff/web/admin-world_sheet_arcade.png` |
| web `out-games_doubles` | changed (the diff reaches it) | 3.49% | `diff/web/out-games_doubles.png` |

## Screenshots

| Screen | Before | After | Changed pixels |
| --- | --- | --- | --- |
| web `admin-games` | <img src="before/web/admin-games.png" width="260"> | <img src="after/web/admin-games.png" width="260"> |  |
| web `admin-games_chase` | <img src="before/web/admin-games_chase.png" width="260"> | <img src="after/web/admin-games_chase.png" width="260"> |  |
| web `admin-games_crossing` | <img src="before/web/admin-games_crossing.png" width="260"> | <img src="after/web/admin-games_crossing.png" width="260"> |  |
| web `admin-games_doubles` | <img src="before/web/admin-games_doubles.png" width="260"> | <img src="after/web/admin-games_doubles.png" width="260"> | <img src="diff/web/admin-games_doubles.png" width="260"> |
| web `admin-games_flappy` | <img src="before/web/admin-games_flappy.png" width="260"> | <img src="after/web/admin-games_flappy.png" width="260"> |  |
| web `admin-games_glider` | <img src="before/web/admin-games_glider.png" width="260"> | <img src="after/web/admin-games_glider.png" width="260"> |  |
| web `admin-games_hop` | <img src="before/web/admin-games_hop.png" width="260"> | <img src="after/web/admin-games_hop.png" width="260"> |  |
| web `admin-games_runner` | <img src="before/web/admin-games_runner.png" width="260"> | <img src="after/web/admin-games_runner.png" width="260"> |  |
| web `admin-games_slicer` | <img src="before/web/admin-games_slicer.png" width="260"> | <img src="after/web/admin-games_slicer.png" width="260"> |  |
| web `admin-games_snakes` | <img src="before/web/admin-games_snakes.png" width="260"> | <img src="after/web/admin-games_snakes.png" width="260"> |  |
| web `admin-games_stack` | <img src="before/web/admin-games_stack.png" width="260"> | <img src="after/web/admin-games_stack.png" width="260"> |  |
| web `admin-org` | <img src="before/web/admin-org.png" width="260"> | <img src="after/web/admin-org.png" width="260"> |  |
| web `admin-root` | <img src="before/web/admin-root.png" width="260"> | <img src="after/web/admin-root.png" width="260"> |  |
| web `admin-world` | <img src="before/web/admin-world.png" width="260"> | <img src="after/web/admin-world.png" width="260"> | <img src="diff/web/admin-world.png" width="260"> |
| web `admin-world_calendar` | <img src="before/web/admin-world_calendar.png" width="260"> | <img src="after/web/admin-world_calendar.png" width="260"> |  |
| web `admin-world_devotionals` | <img src="before/web/admin-world_devotionals.png" width="260"> | <img src="after/web/admin-world_devotionals.png" width="260"> |  |
| web `admin-world_praise` | <img src="before/web/admin-world_praise.png" width="260"> | <img src="after/web/admin-world_praise.png" width="260"> |  |
| web `admin-world_preview_arcade_crowd` | <img src="before/web/admin-world_preview_arcade_crowd.png" width="260"> | <img src="after/web/admin-world_preview_arcade_crowd.png" width="260"> | <img src="diff/web/admin-world_preview_arcade_crowd.png" width="260"> |
| web `admin-world_preview_chat_older` | <img src="before/web/admin-world_preview_chat_older.png" width="260"> | <img src="after/web/admin-world_preview_chat_older.png" width="260"> | <img src="diff/web/admin-world_preview_chat_older.png" width="260"> |
| web `admin-world_preview_chat_start` | <img src="before/web/admin-world_preview_chat_start.png" width="260"> | <img src="after/web/admin-world_preview_chat_start.png" width="260"> | <img src="diff/web/admin-world_preview_chat_start.png" width="260"> |
| web `admin-world_preview_garden_table` | <img src="before/web/admin-world_preview_garden_table.png" width="260"> | <img src="after/web/admin-world_preview_garden_table.png" width="260"> | <img src="diff/web/admin-world_preview_garden_table.png" width="260"> |
| web `admin-world_sheet_arcade` | <img src="before/web/admin-world_sheet_arcade.png" width="260"> | <img src="after/web/admin-world_sheet_arcade.png" width="260"> | <img src="diff/web/admin-world_sheet_arcade.png" width="260"> |
| web `admin-world_sheet_character` | <img src="before/web/admin-world_sheet_character.png" width="260"> | <img src="after/web/admin-world_sheet_character.png" width="260"> |  |
| web `admin-world_sheet_poke` | <img src="before/web/admin-world_sheet_poke.png" width="260"> | <img src="after/web/admin-world_sheet_poke.png" width="260"> |  |
| web `out-games` | <img src="before/web/out-games.png" width="260"> | <img src="after/web/out-games.png" width="260"> |  |
| web `out-games_chase` | <img src="before/web/out-games_chase.png" width="260"> | <img src="after/web/out-games_chase.png" width="260"> |  |
| web `out-games_crossing` | <img src="before/web/out-games_crossing.png" width="260"> | <img src="after/web/out-games_crossing.png" width="260"> |  |
| web `out-games_doubles` | <img src="before/web/out-games_doubles.png" width="260"> | <img src="after/web/out-games_doubles.png" width="260"> | <img src="diff/web/out-games_doubles.png" width="260"> |
| web `out-games_flappy` | <img src="before/web/out-games_flappy.png" width="260"> | <img src="after/web/out-games_flappy.png" width="260"> |  |
| web `out-games_glider` | <img src="before/web/out-games_glider.png" width="260"> | <img src="after/web/out-games_glider.png" width="260"> |  |
| web `out-games_hop` | <img src="before/web/out-games_hop.png" width="260"> | <img src="after/web/out-games_hop.png" width="260"> |  |
| web `out-games_runner` | <img src="before/web/out-games_runner.png" width="260"> | <img src="after/web/out-games_runner.png" width="260"> |  |
| web `out-games_slicer` | <img src="before/web/out-games_slicer.png" width="260"> | <img src="after/web/out-games_slicer.png" width="260"> |  |
| web `out-games_snakes` | <img src="before/web/out-games_snakes.png" width="260"> | <img src="after/web/out-games_snakes.png" width="260"> |  |
| web `out-games_stack` | <img src="before/web/out-games_stack.png" width="260"> | <img src="after/web/out-games_stack.png" width="260"> |  |
| web `out-org` | <img src="before/web/out-org.png" width="260"> | <img src="after/web/out-org.png" width="260"> |  |
| web `out-root` | <img src="before/web/out-root.png" width="260"> | <img src="after/web/out-root.png" width="260"> |  |
| web `out-world` | <img src="before/web/out-world.png" width="260"> | <img src="after/web/out-world.png" width="260"> |  |
| web `out-world_calendar` | <img src="before/web/out-world_calendar.png" width="260"> | <img src="after/web/out-world_calendar.png" width="260"> |  |
| web `out-world_devotionals` | <img src="before/web/out-world_devotionals.png" width="260"> | <img src="after/web/out-world_devotionals.png" width="260"> |  |
| web `out-world_praise` | <img src="before/web/out-world_praise.png" width="260"> | <img src="after/web/out-world_praise.png" width="260"> |  |
| web `out-world_preview_arcade_crowd` | <img src="before/web/out-world_preview_arcade_crowd.png" width="260"> | <img src="after/web/out-world_preview_arcade_crowd.png" width="260"> |  |
| web `out-world_preview_chat_older` | <img src="before/web/out-world_preview_chat_older.png" width="260"> | <img src="after/web/out-world_preview_chat_older.png" width="260"> |  |
| web `out-world_preview_chat_start` | <img src="before/web/out-world_preview_chat_start.png" width="260"> | <img src="after/web/out-world_preview_chat_start.png" width="260"> |  |
| web `out-world_preview_garden_table` | <img src="before/web/out-world_preview_garden_table.png" width="260"> | <img src="after/web/out-world_preview_garden_table.png" width="260"> |  |
| web `out-world_sheet_arcade` | <img src="before/web/out-world_sheet_arcade.png" width="260"> | <img src="after/web/out-world_sheet_arcade.png" width="260"> |  |
| web `out-world_sheet_character` | <img src="before/web/out-world_sheet_character.png" width="260"> | <img src="after/web/out-world_sheet_character.png" width="260"> |  |
| web `out-world_sheet_poke` | <img src="before/web/out-world_sheet_poke.png" width="260"> | <img src="after/web/out-world_sheet_poke.png" width="260"> |  |
