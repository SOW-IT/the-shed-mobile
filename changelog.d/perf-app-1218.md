### Changed
- **The web app downloads about a quarter less before it shows its first screen.** The World and The Plains had come back into the file every page loads first. They now load again only when you open the World, and the Swoop, Hop and Mystic Man rules only when a game opens. The JavaScript every page loads first is about 330 KB smaller compressed (1.38 MB to 1.05 MB).
- **Opening Reimbursements reads less from the database.** To decide whether to show the Past tab, it read every request you made in earlier years; now it stops at the first one that settles it.
