import { describe, expect, test, vi } from "vitest";
import * as seed from "./sweepSeedData.mjs";
import { addedRows, seedChange, seedChangeBetween } from "./seedDiff.mjs";

/** The seed as it is, with some of its exports replaced. */
const seedWith = (over) => ({ ...seed, ...over });
/** The seed with `change` made to the tables it loads. */
const loading = (change) =>
  seedWith({
    bulkRows: (input) => {
      const tables = seed.bulkRows(input);
      return { ...tables, ...change(tables) };
    },
  });
const fighter = { email: "sweep.person9999@sow.org.au", level: 45, kills: 0 };

describe("addedRows", () => {
  test("rows added anywhere, and none", () => {
    expect(addedRows([{ a: 1 }, { a: 2 }], [{ a: 1 }, { a: 9 }, { a: 2 }, { a: 3 }])).toEqual([{ a: 9 }, { a: 3 }]);
    expect(addedRows([{ a: 1 }], [{ a: 1 }])).toEqual([]);
  });

  test("a row gone, changed or moved is no addition", () => {
    expect(addedRows([{ a: 1 }, { a: 2 }], [{ a: 1 }])).toBeNull();
    expect(addedRows([{ a: 1 }], [{ a: 2 }])).toBeNull();
    expect(addedRows([{ a: 1 }, { a: 2 }], [{ a: 2 }, { a: 1 }])).toBeNull();
  });
});

describe("seedChange", () => {
  test("the same seed, a new constant, and a new fighter in the middle of the list only add", () => {
    expect(seedChange(seed, seed)).toBeNull();
    expect(seedChange(seed, seedWith({ NEW_PERSON: 9999 }))).toBeNull();
    expect(seedChange(seed, loading((tables) => ({ plainsProfiles: [tables.plainsProfiles[0], fighter, ...tables.plainsProfiles.slice(1)] })))).toBeNull();
  });

  test("a constant changed or gone", () => {
    expect(seedChange(seed, seedWith({ HURT_HP: seed.HURT_HP + 1 }))).toBe("HURT_HP changed");
    expect(seedChange(seedWith({ OLD_PERSON: 1 }), seed)).toBe("OLD_PERSON changed");
  });

  test("a row another check signs in as changed, or was seeded twice", () => {
    expect(seedChange(seed, loading((tables) => ({ plainsProfiles: tables.plainsProfiles.map((row, i) => (i === 3 ? { ...row, level: row.level + 1 } : row)) })))).toBe("a row of plainsProfiles changed");
    expect(seedChange(seed, loading((tables) => ({ plainsProfiles: [...tables.plainsProfiles, { ...fighter, email: tables.plainsProfiles[0].email }] })))).toMatch(/whom another check may use/);
  });

  test("a first fighter or wallet for someone another check already signs in as", () => {
    const gains = (table, email) => loading((tables) => ({ [table]: [...tables[table], { email, balance: 5000 }] }));
    // Known only by a constant, by a number in a list, by a row in another table, or by name in a check.
    expect(seedChange(seedWith({ CHAT_PERSON: 9999 }), { ...gains("worldWallets", fighter.email), CHAT_PERSON: 9999 })).toMatch(/^worldWallets gained a row for sweep\.person9999@/);
    expect(seedChange(seedWith({ CHAT_PEOPLE: [9998, 9999] }), { ...gains("plainsProfiles", fighter.email), CHAT_PEOPLE: [9998, 9999] })).toMatch(/^plainsProfiles gained a row for/);
    const fighterOnly = seed.bulkRows({ now: Date.now(), year: 2026 }).plainsProfiles.at(-1).email;
    expect(seedChange(seed, gains("worldWallets", fighterOnly))).toMatch(/^worldWallets gained a row for/);
    expect(seedChange(seed, gains("worldWallets", fighter.email), [fighter.email])).toMatch(/^worldWallets gained a row for/);
    expect(seedChange(seed, gains("worldWallets", fighter.email))).toBeNull();
  });

  test("person() changed only for someone past the first forty", () => {
    const person = (i) => (i === seed.CAVERNS_PERSON ? { ...seed.person(i), name: "Someone Else" } : seed.person(i));
    expect(seedChange(seed, seedWith({ person }))).toBe("person() changed");
  });

  test("a new row where everybody sees it: a score, a notice, someone on staff", () => {
    for (const table of ["gameScores", "worldNotices", "staffProfiles", "worldVisitors"]) expect(seedChange(seed, loading((tables) => ({ [table]: [...tables[table], { email: fighter.email }] })))).toBe(`${table} gained 1 row(s)`);
  });

  test("a row only a base from before a schema change gets", () => {
    const head = seedWith({ bulkRows: (input) => ({ ...seed.bulkRows(input), ...(input.classRanks === false ? { plainsProfiles: [] } : {}) }) });
    expect(seedChange(seed, head)).toBe("a row of plainsProfiles changed");
  });

  test("rows that change only under both older schemas at once", () => {
    const head = seedWith({ bulkRows: (input) => ({ ...seed.bulkRows(input), ...(!input.classRanks && !input.versionedBoards ? { plainsProfiles: [] } : {}) }) });
    expect(seedChange(seed, head)).toBe("a row of plainsProfiles changed");
  });

  test("a staff year written into the seed, which only the year it is loaded in tells apart", () => {
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 21), toFake: ["Date"] });
    try {
      expect(seed.staffYearAt(Date.now())).toBe(2027);
      expect(seedChange(seed, seedWith({ bulkRows: (input) => seed.bulkRows({ ...input, year: 2026 }) }))).toBe("a row of staffProfiles changed");
      expect(seedChange(seed, seed)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  test("what a function gives, by lists it keeps to itself; and a function it can't try", () => {
    expect(seedChange(seed, seedWith({ chatHistoryRows: (now, room) => seed.chatHistoryRows(now + 1, room) }))).toBe("chatHistoryRows() changed");
    expect(seedChange(seed, seedWith({ brandNew: () => 1 }))).toMatch(/^brandNew\(\) is new/);
  });
});

test("a helper changed where no sample looks, as in what December's staff year is", () => {
  const staffYearAt = (at) => (new Date(at).getUTCMonth() === 11 ? 2026 : seed.staffYearAt(at));
  expect(seedChange(seed, seedWith({ staffYearAt }))).toBe("staffYearAt() changed");
});

test("nowhere to unpack the two seeds counts as changed", async () => {
  vi.stubEnv("TMPDIR", "/no/such/folder");
  expect(await seedChangeBetween("HEAD")).toMatch(/could not be compared/);
  vi.unstubAllEnvs();
});

test("a seed that can't be read counts as changed", async () => {
  expect(await seedChangeBetween("no-such-ref")).toMatch(/could not be compared/);
});
