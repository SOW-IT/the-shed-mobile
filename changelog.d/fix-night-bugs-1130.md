### Fixed
- **Mahjong: "Take over" on a bot's seat no longer loses the tap.** Pressed
  while the bot's own discard was out for claims, it said to wait and did
  nothing; now it waits for the claim to settle and takes the seat.

### Changed
- **Mahjong bots think about three times faster.** Weighing a discard no
  longer re-splits the honours or allocates on every look, so the table's
  bot moves cost the backend less.
