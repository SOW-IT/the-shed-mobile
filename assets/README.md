# Pictures, sounds and fonts

Every file here that the app's code `require()`s goes out with each over-the-air
update. Expo refuses an update with more than 1,000 files for one platform
(Expo's docs call it a hard limit; the "maximum: 2000" that `eas update` prints
is not the limit), and then phones get no release at all: 2.17.350 stopped at
"Publish to the production channel" with 1,013 files on iOS and 1,016 on
Android.

The update keeps a margin: **975 files or fewer for each platform**. The count
is:

- each different file required from `src/` or `shared/` (two files with the
  same bytes count once, as Expo stores them once),
- plus the files packages add (`PACKAGE_ASSETS` in
  `scripts/lib/updateAssets.mjs`: Ionicons, expo-router's icons and
  react-navigation's, some at several densities; 24 on iOS, 27 on Android),
- plus the JavaScript bundle itself.

`scripts/lib/updateAssets.test.mjs` works this out on every pull request and
fails above 975. `node scripts/update-assets.mjs` prints the count.

## Before adding pictures

- Delete pictures and sounds no screen uses any more, in the same pull request
  that stops using them.
- Reuse a picture the app already has rather than adding a near copy.
- A group of small pictures that are always drawn small (icons, spoils,
  sprites) can share one sheet, drawn by cropping. That changes how they are
  drawn, so check them on a phone.
- A file left in `assets/` that no code requires costs nothing: the bakers'
  sources (the `scripts/plains-*.mjs` scripts read them) can stay.

## When a package changes

The test also fails when `expo-router` or `@expo/vector-icons` is no longer the
version the package files were counted with, as an upgrade can add files.
Count a real export and update `PACKAGE_ASSETS`:

```sh
npx expo export --output-dir dist --dump-assetmap --platform ios --platform android --clear
node scripts/update-assets.mjs dist
```

It prints each platform's real count, how many of its files come from packages,
and the value to set if that has changed. (`dist/` is ignored by git.)
