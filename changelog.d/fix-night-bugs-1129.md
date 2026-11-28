### Fixed
- **Two of verify's iOS checks are steadier.** `backyard-chat` hides the
  keyboard with the chat bar's ✕ instead of Maestro's slow `hideKeyboard`
  (about 290 s → 250 s against the 300 s limit). `arcade-podium` waits for
  the arcade panel to finish closing instead of asserting once
  mid-animation.
