### Changed

- **Comment badges, the Reviewed list, "Waiting on you" and your own profile read far less from the database.** Unread comment counts come from one read of the newest comments instead of two lookups per request, the Reviewed list and home summary skip a per-request lookup they never used, and your own profile no longer reads your sessions for a "Last online" it doesn't show. Nothing on screen changes; it cuts the Convex database bandwidth these use on every app open.
