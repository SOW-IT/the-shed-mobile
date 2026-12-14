// One Intl.DateTimeFormat per locale and set of options, made the first time
// it's asked for and then kept. Making a formatter costs about 65 times what
// formatting with one does (47 µs against 0.7 µs in V8; Hermes not measured), and
// the Calendar asked for a new one for every day on the screen.
//
// Callers in a loop pass options kept in a constant, which finds the
// formatter without building a key; a fresh object each call still works, by
// its key. Never change an options object after passing it: the formatter
// stays the one made for what it held the first time. A swapped-out Intl.DateTimeFormat (a test
// standing in for a runtime without time zones) empties the cache, so the
// stand-in is what formats.
let byKey = new Map<string, Intl.DateTimeFormat>();
let byOptions = new WeakMap<Intl.DateTimeFormatOptions, Intl.DateTimeFormat>();
let madeBy: typeof Intl.DateTimeFormat | undefined;

export const dateFormat = (
  options: Intl.DateTimeFormatOptions,
  locale = "en-AU"
): Intl.DateTimeFormat => {
  if (madeBy !== Intl.DateTimeFormat) {
    byKey = new Map();
    byOptions = new WeakMap();
    madeBy = Intl.DateTimeFormat;
  }
  if (locale === "en-AU") {
    const kept = byOptions.get(options);
    if (kept) return kept;
  }
  const key = `${locale} ${JSON.stringify(options)}`;
  let format = byKey.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, options);
    byKey.set(key, format);
  }
  if (locale === "en-AU") byOptions.set(options, format);
  return format;
};
