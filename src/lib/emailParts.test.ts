import { describe, expect, it } from "vitest";
import { splitEmail } from "./emailParts";

describe("splitEmail", () => {
  it("breaks an address before the @", () => {
    expect(splitEmail("sweep.finance@sow.org.au")).toEqual({
      local: "sweep.finance",
      domain: "@sow.org.au",
    });
  });

  it("leaves names and malformed text alone", () => {
    expect(splitEmail("Sam Lee")).toBeNull();
    expect(splitEmail("Sam @ SOW")).toBeNull();
    expect(splitEmail("@sow.org.au")).toBeNull();
    expect(splitEmail("sam@")).toBeNull();
  });
});
