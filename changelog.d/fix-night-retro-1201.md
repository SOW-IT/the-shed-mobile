### Changed

- A games PR opens only the screens and checks of the games it changes: each arcade game and the Café tables now have their own area in the verify feature map. A Hop-only change opens 23 Hop screens instead of all 97 games routes, so a games PR runs about half the Verify web jobs and waits less for GitHub's 20 runners.
- The review gate counts a Greptile review on a big PR, as Daniel's rule allows when CodeRabbit is busy, so agents are no longer told to wait for a CodeRabbit review that isn't coming.
