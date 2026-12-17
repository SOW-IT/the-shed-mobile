/**
 * What VoiceOver reads for one tappable column of a full-screen attendance
 * chart: the column's title, then each series and its value, the same words
 * the tooltip shows.
 */
export const chartColumnLabel = (
  title: string,
  rows: readonly { label: string; value: number | string }[]
) =>
  rows.length === 0
    ? `${title}: no data`
    : `${title}: ${rows.map((r) => (r.label ? `${r.label} ${r.value}` : `${r.value}`)).join(", ")}`;
