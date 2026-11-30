### Changed
- **A PR can't send phones a call the backend doesn't have yet.** The new Backend first check fails a PR that adds a Convex function, or a new value to a validator, that its own app code already uses, because the over-the-air update reaches phones a few minutes before prod Convex deploys. The Convex part goes in its own PR, merged first.
- **Big PRs can't slip through without a CodeRabbit review.** A Review gate status on each PR stays pending until a big PR's head has a review, and changes to the release and deploy workflows now count as big.
