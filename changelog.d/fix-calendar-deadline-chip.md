### Fixed

- **A deadline in the calendar's week view is easier to tap.** A deadline, or
  any event under an hour, was a 22pt block, too small to tap reliably. It now
  takes a 44pt tap around it and looks the same.
- **The web sweep's calendar screens no longer change with the day of the
  week.** The sweep seeded one deadline a day ahead, which on a Sunday is next
  week, so the week view showed it on six days and not on the seventh. The
  tap-target audit came in on a Sunday and passed. Main's 2.14.31 run seeded
  late on Sunday and opened the screens after midnight, so it saw the block and
  failed. The sweep now also seeds a deadline three hours before the seed time, so whichever
  week the calendar opens on has one, and the audit always measures it.
