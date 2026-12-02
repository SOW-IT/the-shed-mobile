import { lookFor, OUTFIT, SEATS, type Look } from "../../shared/world";

/**
 * `?preview=garden-table`: two made-up people sitting at the garden table,
 * on its far and right chairs, with the left one left for you, for the
 * sweep's and verify's screenshots. They're only on your screen. Ada wears
 * a dress; Ben, side on to the table, trousers and a braid, so a check sees
 * a lap's trousers resting on the seat (the seeded accounts wear none).
 */
export const TABLE_PREVIEW = [
  { first: "Ada", seat: "garden-table-0", wears: { outfit: OUTFIT.Dress } },
  { first: "Ben", seat: "garden-table-1", wears: { pants: 1, pantsColour: 4, hair: 14 } },
].map(({ first, seat, wears }: { first: string; seat: string; wears: Partial<Look> }, i) => {
  const at = SEATS.garden.find((s) => s.id === seat)!;
  return {
    memberId: `preview-table-${i}`,
    name: `${first} Test`,
    look: { ...lookFor(`${first.toLowerCase()}.test@example.com`), ...wears },
    walk: { fromX: at.x, fromZ: at.z, toX: at.x, toZ: at.z, startedAt: 0 },
    seat,
  };
});
