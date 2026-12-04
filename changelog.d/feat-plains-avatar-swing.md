### Changed

- **Swinging a sword in the Plains costs the phone less.** Only the sword arm is redrawn while you swing; the rest of your character leans and steps forward as one piece instead of being rebuilt 60 times a second, and the white arc behind the blade only fades. A swing looks the same as before.
- **Walking in the Plains costs the phone less too.** A walking fighter's body is built once a frame for all its layers, not once per layer: half the drawing work on web (3.8 builds a frame to 2.0).
- **The Plains is open in the production app.** The Garden's portal, Wilfred, the signpost and the World map are there for everyone.

### Fixed

- **The World menu's last row reads in full.** With World map beside Settings and Leave, each button showed only its first letter; a row of three now puts each label under its icon.
