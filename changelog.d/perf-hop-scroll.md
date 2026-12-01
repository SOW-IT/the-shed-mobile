### Fixed

- Hop stays smooth while the page scrolls up as you climb. The page now moves as one piece instead of every platform being moved and drawn again each frame, so a frame that scrolls costs about the same as one that doesn't. Every game's board also stops making React search it for changes on every frame.
