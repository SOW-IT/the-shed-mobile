### Fixed

- **Hits in The Plains land with their numbers.** The damage number, the snail's health bar and a kill used to show a beat after your sword visibly hit, by however long your connection took. The server still works out every hit, but it now answers in time for the moment your swing lands, on connections up to about a quarter of a second.
- **Holding attack stays in step.** Over a long hold, your swings on screen drifted away from the server's, so numbers came at the wrong point of the swing. Each swing now starts exactly where the last one ended.
- **A snail's health bar drops with its damage number**, not a moment after.
- **The Plains runs smoother on phones.** Grass, flowers, trees and snails that are off screen are no longer drawn, and plants no longer redraw on every frame.
