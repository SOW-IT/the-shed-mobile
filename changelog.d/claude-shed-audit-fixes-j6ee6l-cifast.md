### Changed
- **The main test job runs only what a pull request can change.** One that touches nothing in the backend or the shared rules skips their tests and lint, and lint now runs beside the type check. Merges to `main` still run everything.
