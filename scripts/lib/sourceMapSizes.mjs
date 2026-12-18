// How many bytes of a bundled file each source file put there, from its
// source map (version 3): app-perf.mjs --bundle uses it to say what every
// page's first file holds. Decoded here so the script needs no new package.

const BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const DIGIT = new Map([...BASE64].map((char, value) => [char, value]));

/** One mapping segment's numbers (Base64 VLQ). */
export const decodeSegment = (segment) => {
  const numbers = [];
  let value = 0;
  let shift = 0;
  for (const char of segment) {
    const digit = DIGIT.get(char);
    if (digit === undefined) throw new Error(`not Base64 VLQ: ${segment}`);
    value += (digit & 31) << shift;
    if (digit & 32) {
      shift += 5;
      continue;
    }
    numbers.push(value & 1 ? -(value >>> 1) : value >>> 1);
    value = 0;
    shift = 0;
  }
  if (shift !== 0) throw new Error(`segment ends mid-number: ${segment}`);
  return numbers;
};

// Where each mapping starts, [line, column, source], for a plain map or an
// indexed one (Metro's: a section per module, each with its own offset).
const segmentsOf = (map, at = { line: 0, column: 0 }) => {
  if (map.sections) {
    return map.sections.flatMap((section) => segmentsOf(section.map, section.offset));
  }
  const found = [];
  let source = 0;
  map.mappings.split(";").forEach((line, row) => {
    let column = row === 0 ? at.column : 0;
    for (const segment of line.split(",")) {
      if (segment === "") continue;
      const [columnDelta, sourceDelta] = decodeSegment(segment);
      column += columnDelta;
      if (sourceDelta !== undefined) source += sourceDelta;
      const owner = sourceDelta === undefined ? "(no source)" : map.sources[source] ?? "(no source)";
      found.push([at.line + row, column, owner]);
    }
  });
  return found;
};

/**
 * Bytes of `code` by source file: each mapping runs to the next one on its
 * line, or to the line's end. Code before a line's first mapping, and
 * mappings with no source, count as "(no source)".
 */
export const bytesBySource = (code, map) => {
  const lines = code.split("\n");
  const sizes = new Map();
  const add = (name, bytes) => {
    if (bytes > 0) sizes.set(name, (sizes.get(name) ?? 0) + bytes);
  };
  const byLine = new Map();
  for (const [line, column, owner] of segmentsOf(map)) {
    if (!byLine.has(line)) byLine.set(line, []);
    byLine.get(line).push([column, owner]);
  }
  lines.forEach((text, line) => {
    const starts = (byLine.get(line) ?? []).sort((a, b) => a[0] - b[0]);
    let from = 0;
    let owner = "(no source)";
    for (const [column, next] of starts) {
      add(owner, Math.min(column, text.length) - from);
      from = Math.min(column, text.length);
      owner = next;
    }
    add(owner, text.length - from);
  });
  return sizes;
};

/** A source path grouped by its npm package, or kept as the app's own file. */
export const packageOf = (path) => {
  const at = path.lastIndexOf("node_modules/");
  if (at === -1) return path.replace(/^(\.\.\/)+|^\/+/, "");
  const parts = path.slice(at + "node_modules/".length).split("/");
  return parts[0].startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
};
