### Changed
- **The main test job runs only what a pull request can change.** One that touches nothing in the backend or the shared rules skips most of their tests and their lint. Merges to `main` still run everything.
