### Changed
- **Error messages, confirmations and loading labels read in one voice.** About 140 messages were reworded to say what happened and what to do next: "Request not found." is now "We couldn't find that request. It may have been removed.", "BSB is required." is "Enter the BSB.", and the Spotify and YouTube errors say whether to try again or check the link.
- **Confirmation buttons name what they do.** "Remove", "Delete" and "Discard" became "Remove pairing", "Delete entry", "Discard changes" and so on, in sentence case ("Cancel request", not "Cancel Request"), and every confirmation title is a question.

### Fixed
- **A failed save no longer shows the server's internal error text.** A message like `[CONVEX M(requests:approve)] [Request ID: …] Server Error` is now "Something went wrong on our side. Please try again.", and the crash screen says what to do instead of printing the raw error.
