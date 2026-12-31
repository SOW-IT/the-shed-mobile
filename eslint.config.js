const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");
const convexPlugin = require("@convex-dev/eslint-plugin");
const comments = require("@eslint-community/eslint-plugin-eslint-comments/configs");
const globals = require("globals");

// The PR that added these rules (branch chore/pstack-cleanup) lists the review
// comments and commits behind each one. CI runs `eslint . --max-warnings 0`,
// so a rule here is an error or it isn't here.

const webBlindDialogs = [
  {
    selector: "CallExpression[callee.object.name='Alert'][callee.property.name='alert']",
    message:
      "Alert.alert does nothing on web. Use notify() from @/lib/notify. A multi-button sheet on a native-only branch needs a disable comment saying so.",
  },
  {
    selector: "CallExpression[callee.object.name='window'][callee.property.name=/^(alert|confirm|prompt)$/]",
    message: "window.alert/confirm/prompt don't exist on iOS and Android. Use notify() from @/lib/notify, or ConfirmDialog from @/components/ui.",
  },
];

// Colours come from the theme (useAppTheme, or fixedColours for the few that
// don't change with it), so dark mode can't miss one.
const colourLiteral = {
  selector: "Literal[value=/^(#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})|rgba?\\(.*)$/]",
  message: "Take colours from useAppTheme(), or fixedColours in src/theme.ts for one that is the same in both themes.",
};

const rawLinking = {
  selector: "CallExpression[callee.object.name='Linking'][callee.property.name='openURL']",
  message:
    "Linking.openURL rejects when nothing handles the URL, and the rejection goes unhandled. Use openExternalLink from @/lib/openExternalLink.",
};

// `as never` fits any type, so it switches type checking off for the value
// without saying what type it should have been.
const asNever = {
  selector: "TSAsExpression > TSNeverKeyword.typeAnnotation",
  message: "`as never` turns type checking off. Give the value its real type, or assert to the type the call expects.",
};

// `as unknown as X` makes any value an X, like `as never`. The web-only
// escapes that need one live in src/lib/webOnly.ts.
const doubleCast = {
  selector: "TSAsExpression > TSAsExpression.expression[typeAnnotation.type='TSUnknownKeyword']",
  message:
    "`as unknown as` turns type checking off. Give the value its real type; for a web-only style or DOM node use the helpers in src/lib/webOnly.ts.",
};

const droppedTransform = {
  selector:
    "Property[key.name='transform'] > ConditionalExpression.value > :matches(Identifier[name='undefined'], Literal[raw='null']), Property[key.name='transform'] > LogicalExpression.value",
  message:
    "A transform that goes from a list to undefined reaches React Native as null and crashes the render (\"Cannot read property 'forEach' of null\"). Always pass a list: [] or the identity transform.",
};

// Icon fonts that would ship whole. Shared by every no-restricted-imports
// below: a later block's options replace an earlier one's for its files.
const iconFontPaths = [
  {
    name: "@expo/vector-icons",
    message:
      "Import one icon set, e.g. @expo/vector-icons/Ionicons. The package root ships every icon font in the app.",
  },
  {
    name: "@expo/vector-icons/MaterialCommunityIcons",
    message: "This ships a 1.3 MB font. Add the glyph to MaterialSubsetIcons in src/components/ui/subsetIcons.ts.",
  },
  {
    name: "@expo/vector-icons/FontAwesome",
    message: "This ships a 166 KB font. Add the glyph to FontAwesomeSubsetIcons in src/components/ui/subsetIcons.ts.",
  },
];

// Values strung along one line with a middle dot ("Best 4,210 · 3rd") read as
// machine-made (Daniel, 30 Nov 2026: "very AI"). Lay the values out instead:
// a line or a column each, or a label and its value. Swapping the dot for a
// bullet, pipe, dash or slash is the same habit, so the bullets are caught too.
const SEPARATOR_DOT = /[\u00B7\u2022\u2219]/;
const copyPlugin = {
  rules: {
    "no-dot-separator": {
      meta: {
        type: "suggestion",
        schema: [],
        messages: {
          dot: "Don't join values with a middle dot or bullet. Give each its own line or column, or a label and a value (CODING_STANDARDS.md, \"Screens\").",
        },
      },
      create(context) {
        const check = (node, text) => {
          if (typeof text === "string" && SEPARATOR_DOT.test(text)) context.report({ node, messageId: "dot" });
        };
        return {
          Literal: (node) => check(node, node.value),
          TemplateElement: (node) => check(node, node.value.cooked ?? node.value.raw),
          JSXText: (node) => check(node, node.value),
        };
      },
    },
  },
};

module.exports = defineConfig([
  {
    files: ["src/**/*.ts", "src/**/*.tsx", "shared/**/*.ts"],
    ignores: ["**/*.test.ts", "**/*.test.tsx"],
    plugins: { copy: copyPlugin },
    rules: { "copy/no-dot-separator": "error" },
  },
  expoConfig,
  comments.recommended,
  {
    linterOptions: { reportUnusedDisableDirectives: "error" },
    rules: {
      "@eslint-community/eslint-comments/require-description": ["error", { ignore: ["eslint-enable"] }],
      "@eslint-community/eslint-comments/no-unlimited-disable": "error",
      "react-hooks/exhaustive-deps": "error",
    },
  },
  {
    // These draw while people walk, so they need React Compiler's caching. One
    // bit of syntax it can't compile turns it off for the whole component, with
    // no error: a `??=` in WorldScreen (#840) redrew the entire World each time
    // anyone moved.
    files: ["src/world/WorldScreen.tsx", "src/world/Garden.tsx", "src/world/ChatLog.tsx"],
    rules: { "react-hooks/todo": "error", "react-hooks/unsupported-syntax": "error" },
  },
  {
    files: ["**/*.js", "**/*.cjs", "**/*.mjs"],
    languageOptions: { globals: globals.node },
  },
  {
    // The same commit gives the same screenshots on CI (UTC) and this Mac
    // (Sydney): every page the sweep and the checks open pins its time zone
    // and locale (scripts/lib/pinnedBrowser.mjs).
    files: ["scripts/**/*.mjs"],
    rules: {
      "import/named": "error",
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.property.name=/^new(Page|Context)$/][callee.object.name=/^(browser|chromium)$/]:not(:has(ObjectExpression > SpreadElement > Identifier[name='PINNED']))",
          message: "Open pages with { ...PINNED, ... } from scripts/lib/pinnedBrowser.mjs, so times read the same on CI and this Mac.",
        },
        {
          // #711: the time can pass between reading it and pausing.
          selector: "CallExpression[callee.property.name='pauseAt'][callee.object.property.name='clock']",
          message: "Pause the page's clock with pauseClock(page, ms) from scripts/lib/pageClock.mjs, which copes with the time passing before the pause arrives.",
        },
      ],
    },
  },
  {
    files: ["scripts/lib/pageClock.mjs"],
    rules: { "no-restricted-syntax": "off" },
  },
  {
    files: ["**/*.ts", "**/*.tsx"],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: __dirname },
    },
    rules: {
      "import/namespace": "off",
      "no-restricted-imports": [
        "error",
        {
          paths: iconFontPaths,
        },
      ],
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_", destructuredArrayIgnorePattern: "^_", ignoreRestSiblings: true },
      ],
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": ["error", { checksVoidReturn: { attributes: true, arguments: false } }],
      // docs/agent-retro.md says what each of these stops. Hits in code older
      // than a rule are listed in eslint-suppressions.json, which can only
      // shrink: fix one and run `npx eslint . --prune-suppressions`.
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unsafe-argument": "error",
      "@typescript-eslint/no-unsafe-assignment": "error",
      "@typescript-eslint/no-unsafe-call": "error",
      "@typescript-eslint/no-unsafe-member-access": "error",
      "@typescript-eslint/no-unsafe-return": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      // `as Href` is needed when expo-router's typed routes are generated
      // (.expo/types, by Metro) and looks unneeded when they aren't (CI).
      "@typescript-eslint/no-unnecessary-type-assertion": ["error", { typesToIgnore: ["Href"] }],
      "@typescript-eslint/ban-ts-comment": ["error", { "ts-expect-error": "allow-with-description", minimumDescriptionLength: 10 }],
      "@typescript-eslint/switch-exhaustiveness-check": ["error", { considerDefaultExhaustiveForUnions: true }],
      "@typescript-eslint/await-thenable": "error",
      "@typescript-eslint/only-throw-error": "error",
      "@typescript-eslint/prefer-promise-reject-errors": "error",
      "@typescript-eslint/use-unknown-in-catch-callback-variable": "error",
      "@typescript-eslint/no-base-to-string": "error",
      // Spreading a string by code point is how this code counts characters.
      "@typescript-eslint/no-misused-spread": ["error", { allow: [{ from: "lib", name: "string" }] }],
      "@typescript-eslint/restrict-template-expressions": "error",
      "no-restricted-syntax": ["error", asNever, doubleCast],
    },
  },
  {
    files: ["src/**/*.ts", "src/**/*.tsx"],
    rules: {
      "no-restricted-syntax": ["error", ...webBlindDialogs, rawLinking, colourLiteral, asNever, doubleCast, droppedTransform],
      // An index key hands a row's state to its neighbour when a row is added
      // or removed above it. Key on the item (keysFor/keyed in
      // src/lib/listKeys.ts), or useRowIds for an editable list.
      "react/no-array-index-key": "error",
    },
  },
  {
    // The palettes themselves.
    files: ["src/theme.ts", "src/components/calendar/categoryColours.ts", "src/components/games/guessColours.ts", "src/components/games/shooterColours.ts", "src/components/games/spotOnColours.ts", "src/world/palette.ts", "src/worldColours.ts"],
    rules: { "no-restricted-syntax": ["error", ...webBlindDialogs, rawLinking, asNever, doubleCast, droppedTransform] },
  },
  {
    // The garden loads lazily (src/app/world.tsx imports it with import()).
    // A static import from anywhere else would load it at startup.
    files: ["src/**/*.ts", "src/**/*.tsx"],
    ignores: ["src/world/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          // A rule set again here replaces the one above, so it repeats the
          // icon-font paths.
          paths: iconFontPaths,
          patterns: [
            {
              group: ["@/world/*", "**/world/*"],
              message: "Load the garden with import() from src/app/world.tsx, so it isn't part of startup.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["convex/**/*.ts"],
    plugins: { "@convex-dev": convexPlugin },
    rules: {
      "@convex-dev/no-old-registered-function-syntax": "error",
      "@convex-dev/require-args-validator": "error",
      "@convex-dev/explicit-table-ids": "error",
      "@convex-dev/no-filter-in-query": "error",
      "@convex-dev/no-schema-import-cycle": "error",
      "@convex-dev/no-duplicate-indexes": "error",
      "@convex-dev/no-top-of-hour-crons": "error",
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "MemberExpression[property.name='length'] > AwaitExpression.object > CallExpression.argument[callee.property.name='collect']",
          message:
            "`.collect().length` reads every row to count them. Keep a counter (convex/memberCount.ts, convex/attendanceCounts.ts) or paginate.",
        },
        {
          selector: "CallExpression[callee.property.name=/^run(After|At)$/] > MemberExpression.arguments[object.object.name='api']",
          message: "Schedule internal functions (internal.*), not public api.*, so the scheduled work can't also be called from a client.",
        },
        asNever,
        doubleCast,
      ],
    },
  },
  {
    // Environment variables are read in one module per runtime, which lists
    // them all: src/env.ts for the app, convex/environment.ts for the backend.
    files: ["src/**/*.ts", "src/**/*.tsx", "convex/**/*.ts"],
    ignores: ["src/env.ts", "convex/environment.ts", "convex/**/*.test.ts"],
    rules: { "no-process-env": "error" },
  },
  {
    files: ["convex/**/*.test.ts"],
    rules: { "@convex-dev/no-filter-in-query": "off", "no-restricted-syntax": ["error", asNever, doubleCast] },
  },
  {
    ignores: ["dist/**", "coverage/**", "convex/_generated/**", ".expo/**", ".verify/**", "ios/**", "android/**", "plains-server/.wrangler/**"],
  },
]);
