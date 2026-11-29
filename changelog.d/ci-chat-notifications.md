### Changed
- Google Chat posts from GitHub Actions share one card design: "The SHED <version>" in the header, a green, amber or red status icon and status line, key facts as rows, long lists folded, and buttons to the PR, run or update.
- A release is one Chat thread: one card for the release, listing every pull request it took in, with the over-the-air update, the prod backend deploy and store builds replying under it. Failures and warnings post on their own so they stand out.
- The prod Convex deploy now posts to Chat. A latest over-the-air version that couldn't be raised now shows as a failure instead of a success.
- The weekly Convex usage report and the warehouse checks post cards instead of plain text. A card Chat refuses is sent again as text.
