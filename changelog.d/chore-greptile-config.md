### Changed
- **Greptile reviews are manual only.** A new `.greptile/config.json` stops Greptile reviewing PRs by itself, keeps each review at the 1-credit tier, skips bot PRs and generated files, and tells it what this repo cares about. AGENTS.md describes when Greptile and CodeRabbit are asked.
- **`pr-status` counts open Greptile threads**, alongside CodeRabbit's, before it says a PR is done.
