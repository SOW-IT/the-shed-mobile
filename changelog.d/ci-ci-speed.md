### Changed

- CI is faster: lint, typecheck and knip, and four shards of the tests run side by side, and the `ci` check now waits for them and checks coverage over all the shards.
- The web sweep splits its screens across up to four parallel jobs, and keeps Metro's cache and the local Convex backend between runs, so a full sweep no longer runs into its time limit.
- CI and the Mac use one eas-cli version, 27.11.0, named in `eas.json` and in every EAS workflow.
- Swoop's slowest tests (a perfect run of each world, and the long daylight runs) moved into files of their own, so CI's test shards run them side by side instead of one shard taking five minutes.
