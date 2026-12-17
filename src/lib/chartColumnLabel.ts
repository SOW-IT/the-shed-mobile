type ColumnRow = { label: string; value: number | string };

/**
 * What VoiceOver reads for one tappable column of a full-screen attendance
 * chart: the column's title, then each series and its value, the same words
 * the tooltip shows.
 */
export const chartColumnLabel = (title: string, rows: readonly ColumnRow[]) =>
  rows.length === 0
    ? `${title}: no data`
    : `${title}: ${rows.map((r) => (r.label ? `${r.label} ${r.value}` : `${r.value}`)).join(", ")}`;

/**
 * The accessibility props of one chart column. In the small card the columns
 * are hidden (the card is one "Tap to expand" button). In full screen each is
 * a button that reads its values; whether its tooltip is open is `selected`
 * on iOS (VoiceOver's trait) and `aria-pressed` on web, because ARIA doesn't
 * allow `aria-selected` on a button.
 */
export const chartColumnA11y = ({
  fullscreen,
  selected,
  title,
  rows,
  web,
}: {
  fullscreen: boolean;
  selected: boolean;
  title: string;
  rows: readonly ColumnRow[];
  web: boolean;
}) => {
  if (!fullscreen) return { accessible: false } as const;
  const base = {
    accessible: true,
    accessibilityRole: "button",
    accessibilityLabel: chartColumnLabel(title, rows),
  } as const;
  return web
    ? { ...base, "aria-pressed": selected }
    : { ...base, accessibilityState: { selected } };
};
