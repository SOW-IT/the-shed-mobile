### Changed

- Lint and the type checker catch more of what review kept catching by hand: `any`, `as unknown as`, unhandled switch cases, rejected promises that aren't errors, and a bare `pauseAt` in a web check. Older hits sit in a list that can only shrink, and `CODING_STANDARDS.md` holds the rules review applies. Nothing changes for anyone using the app.
