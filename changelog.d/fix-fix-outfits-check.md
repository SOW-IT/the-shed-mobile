### Fixed
- **The iOS `outfits` verify check picks the shirt's "any colour" swatch
  again.** The swatch counted as visible while it sat under the Randomise and
  Save buttons, so the tap landed on the footer and the check ran out of time.
  The check now swipes the row into the list before each tap, and does the
  same for the hex box, and closes the keyboard with a tap on the
  Bottoms heading, since `hideKeyboard` can't on this screen.
- **One failing verify check no longer hides the rest.** Every check of a
  platform now runs, and the step names each one that failed, where before
  the first failure skipped the checks after it. A failing web step no longer
  stops the iOS steps either.
- **The iOS character editor checks open the editor after one another.** The
  editor leaves `?sheet=character` on the World when it closes, so the next
  check's identical link did nothing and eye-shapes and character-camera
  failed whenever outfits passed before them. Each now opens the plain World
  first.
