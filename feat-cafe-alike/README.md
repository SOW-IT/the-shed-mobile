# verify: scoped, passed

Commit ac8cfe671b plus uncommitted changes on feat/cafe-alike, against origin/main at e554c3b.

- because world: convex/cafeGames.ts
- because world: convex/cafeGamesData.ts
- because games-cafe: shared/cafeBots/index.ts
- because games-cafe, world: shared/cafeGames.ts
- because games-cafe: src/components/games/CafeTableGames.tsx
- because games-cafe: src/components/games/cafe/CafeBoards.tsx
- because games-cafe: src/components/games/cafe/CafeParts.tsx
- because games-cafe: src/components/games/cafe/Solid3D.tsx
- because games-cafe: src/components/games/cafe/Table3D.tsx
- because games-cafe: src/lib/games/cafeLocal.ts
- because games-cafe: src/lib/games/cafePick.ts
- because games-cafe: src/lib/games/table3d.ts
- because world: src/world/CafeGames.tsx
- because world: src/world/useCafe.ts
- because world: src/worldColours.ts
- because games-cafe: shared/cafeAlike.ts
- because games-cafe: src/components/games/cafe/Alike.tsx

| Step | Result | Time | Detail |
| --- | --- | --- | --- |
| base tree | ✔ pass | 0s |  |
| native fingerprint | ✔ pass | 9s | unchanged on iOS and Android: over-the-air updates reach current builds |
| lint | ✔ pass | 198s |  |
| unused code (knip) | ✔ pass | 8s |  |
| typecheck | ✔ pass | 44s |  |
| related unit tests | ✔ pass | 25s | 2524 passed (2524) |

## Screenshots

| Screen | Before | After | Changed pixels |
| --- | --- | --- | --- |
