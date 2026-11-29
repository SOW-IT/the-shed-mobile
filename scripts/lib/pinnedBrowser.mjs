// Every page the sweep and verify's checks open reads the clock in Sydney,
// in Australian English, whatever the machine running it is set to (CI runs
// in UTC, this Mac in Sydney), so a time or date on screen reads the same on
// both. eslint.config.js fails a newPage or newContext without it.
export const PINNED = { timezoneId: "Australia/Sydney", locale: "en-AU" };
