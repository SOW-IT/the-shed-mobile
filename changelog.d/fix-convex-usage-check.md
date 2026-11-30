### Fixed

- The weekly Convex usage check works again. It had failed every week because the repository has no `CONVEX_ACCESS_TOKEN`. Without one it now reads database bandwidth through the production and dev deploy keys the repo already has. When it can't read usage, the job summary says which secret to add and where. A usage warning with no Google Chat webhook now fails the run instead of passing without telling anyone. Runs by hand can tick **dry run** to print the Chat card.
