### Changed

- Verify web: a Plains change runs the Plains checks (and the World checks that go through the Plains) instead of all of the World's, and Plains art no longer counts as a change to the whole app. Plains PRs take 3 or 4 check jobs a push instead of 8 or 9 (16 to 18 with new art).

### Fixed

- A change to the Archer's numbers that leaves the Moves card check behind now fails `ci` on that PR, instead of turning Verify web red on every PR after it.
