### Changed
- **A test now finds one kind of mistake that stops the app only on phones.** For developers: a function marked
  `"worklet"` runs on the animation thread and can only call others marked the same way. The web build runs such a
  call without complaint; an iPhone stops with an error.
