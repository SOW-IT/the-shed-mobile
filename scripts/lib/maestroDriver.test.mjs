import { describe, expect, test } from "vitest";
import { formatBytes, maestroOpts, maestroTestFlags } from "./maestroDriver.mjs";

describe("maestroTestFlags", () => {
  test("keeps the driver and pins its port", () => {
    expect(maestroTestFlags(22187)).toEqual(["--no-reinstall-driver", "--driver-host-port", "22187"]);
  });
});

describe("maestroOpts", () => {
  test("moves Java's temp folder into the run", () => {
    expect(maestroOpts(undefined, "/w/.verify/run/after/maestro-tmp")).toBe("-Djava.io.tmpdir=/w/.verify/run/after/maestro-tmp");
  });

  test("keeps options already set", () => {
    expect(maestroOpts(" -Xmx2g ", "/t")).toBe("-Xmx2g -Djava.io.tmpdir=/t");
  });

  test("refuses a path the launcher would split", () => {
    expect(() => maestroOpts("", "/my work/tmp")).toThrow(/spaces/);
  });
});

describe("formatBytes", () => {
  test("reads like a person wrote it", () => {
    expect(formatBytes(0)).toBe("0 bytes");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(2.8 * 1024 ** 3)).toBe("2.8 GB");
  });
});
