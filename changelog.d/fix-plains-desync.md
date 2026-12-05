### Fixed
- **The Plains: quick taps of attack always swing.** A tap shorter than the room's 50 ms step used to do nothing in the room while the phone showed a hit. Now every tap is one swing, on the phone and in the room alike.
- **The Plains: a dropped connection comes back to the same fight.** Reconnecting used to bring every snail back on full HP and put you at the gate. Now, for 30 seconds after a lost connection, the snails stay as hurt as you left them and you stand where you were.
- **The Plains: a stalled connection says so.** After 0.6 s without word from the room, the field shows "Reconnecting…", dims and stops the snails, and swings nothing. When the room is heard again the snails reappear where they are, instead of racing there. Your fighter stops and can't be hurt while the room can't hear you.

### Changed
- **The Plains: a hit's knockback and flash wait for the room.** They no longer play for a swing the room didn't make. On a normal connection they still show on the swing's impact frame.
