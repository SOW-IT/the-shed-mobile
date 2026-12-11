### Changed

- The Praise List scrolls smoothly on a phone. The Approved list now draws only the songs near the screen, where it used to keep every loaded song drawn and redraw them all each time another page arrived. On the iOS Simulator, scrolling through 400 songs held up the app for about 0.6 s, down from about 2.1 s. The longest pause went from about 0.6 s to under 0.12 s. Typing in its search no longer freezes the list for half a second.
- To review and Mine, also in the Praise List, redraw only the requests that just loaded, not every card above them. Scrolling through declined requests holds the app up half as long as before.
