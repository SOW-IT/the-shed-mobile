### Changed

- CI starts fewer jobs for each PR. Lint, typecheck, knip, Expo versions and every unit test run in the one `ci` job, where they were seven jobs. The Web sweep and Verify web are planned in one job, where they were two. On a PR, Verify web's screen jobs open the screens as all four roles and stand in for the Sweep screens jobs. The same screens are checked in fewer jobs, and leader and staff screens now get a before-and-after comparison too. Behaviour checks are packed into jobs of about seven minutes.
- The sweep and Verify web's screens split across up to 6 jobs, one limit for both (it was 4), and CI's slow setup steps have their own time limits, so a stall fails in minutes.
