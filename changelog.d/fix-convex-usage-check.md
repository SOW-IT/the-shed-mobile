### Fixed

- The weekly Convex usage check now says why it failed. It has failed every week since it was added because the repository has no `CONVEX_ACCESS_TOKEN` secret. The job summary now names that secret, where to create it and where to add it. A usage warning with no Google Chat webhook now fails the run instead of passing without telling anyone. Runs by hand can tick **dry run** to print the Chat card.
