import { describe, expect, test } from "vitest";
import { SIGNATURE_HEADER, SIGNATURE_WINDOW_MS, SIGNED_AT_HEADER, signBody, signedHeaders, verifyBody } from "./plainsSignature";

describe("milestone signatures", () => {
  test("a body signed with the secret checks out, a changed body or another secret doesn't", async () => {
    const at = 1_000_000;
    const signature = await signBody("s3cret", '{"a":1}', at);
    expect(await verifyBody("s3cret", '{"a":1}', `${at}`, signature, at + 1000)).toBe(true);
    expect(await verifyBody("s3cret", '{"a":2}', `${at}`, signature, at)).toBe(false);
    expect(await verifyBody("other", '{"a":1}', `${at}`, signature, at)).toBe(false);
    expect(await verifyBody("s3cret", '{"a":1}', `${at}`, signature.slice(1), at)).toBe(false);
  });

  test("an old or future time, or missing parts, are refused", async () => {
    const at = 1_000_000;
    const signature = await signBody("s3cret", "x", at);
    expect(await verifyBody("s3cret", "x", `${at}`, signature, at + SIGNATURE_WINDOW_MS + 1)).toBe(false);
    expect(await verifyBody("s3cret", "x", `${at}`, signature, at - SIGNATURE_WINDOW_MS - 1)).toBe(false);
    expect(await verifyBody("s3cret", "x", "soon", signature, at)).toBe(false);
    expect(await verifyBody("s3cret", "x", null, signature, at)).toBe(false);
    expect(await verifyBody("s3cret", "x", `${at}`, null, at)).toBe(false);
    expect(await verifyBody("", "x", `${at}`, signature, at)).toBe(false);
  });

  test("the headers carry the time and the signature", async () => {
    const headers = await signedHeaders("s3cret", "x", 5);
    expect(headers[SIGNED_AT_HEADER]).toBe("5");
    expect(headers[SIGNATURE_HEADER]).toBe(await signBody("s3cret", "x", 5));
  });
});
