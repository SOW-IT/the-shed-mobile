### Changed

- The lint rules from the PR before this one now cover `src/` too, with its `any` and `as unknown as` uses replaced by real types, and the type checker refuses missing returns, unused parameters and unreachable code. Nothing changes for anyone using the app.
