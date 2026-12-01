import { lookFor, SEATS } from "../../shared/world";

/**
 * `?preview=garden-table`: two made-up people sitting at the garden table,
 * on its far and right chairs, with the left one left for you, for the
 * sweep's and verify's screenshots. They're only on your screen.
 */
export const TABLE_PREVIEW = [
  { first: "Ada", seat: "garden-table-0" },
  { first: "Ben", seat: "garden-table-1" },
].map(({ first, seat }, i) => {
  const at = SEATS.garden.find((s) => s.id === seat)!;
  return {
    memberId: `preview-table-${i}`,
    name: `${first} Test`,
    look: lookFor(`${first.toLowerCase()}.test@example.com`),
    walk: { fromX: at.x, fromZ: at.z, toX: at.x, toZ: at.z, startedAt: 0 },
    seat,
  };
});
