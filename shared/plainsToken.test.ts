import { describe, expect, test } from "vitest";
import { verifyConvexToken, type Jwk } from "./plainsToken";

const base64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const encodeJson = (value: unknown) => base64Url(new TextEncoder().encode(JSON.stringify(value)));

const ISSUER = "https://example.convex.site";
const NOW = 1_700_000_000_000;

const keyPair = () =>
  crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);

const sign = async (key: CryptoKey, header: unknown, claims: unknown) => {
  const body = `${encodeJson(header)}.${encodeJson(claims)}`;
  const signature = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(body)));
  return `${body}.${base64Url(signature)}`;
};

describe("Convex sign-in tokens in the room", () => {
  test("a token signed by the deployment's key gives the user id; anything else gives nothing", async () => {
    const pair = await keyPair();
    const other = await keyPair();
    const jwk: Jwk = { ...(await crypto.subtle.exportKey("jwk", pair.publicKey)), kid: "k1" };
    const keys = [jwk];
    const claims = { sub: "user123|session9", iss: ISSUER, aud: "convex", exp: NOW / 1000 + 60 };
    const header = { alg: "RS256", kid: "k1" };
    expect(await verifyConvexToken(await sign(pair.privateKey, header, claims), keys, ISSUER, "convex", NOW)).toBe("user123");
    expect(await verifyConvexToken(await sign(pair.privateKey, { alg: "RS256" }, { ...claims, aud: ["convex", "x"] }), keys, ISSUER, "convex", NOW)).toBe("user123");
    expect(await verifyConvexToken(await sign(other.privateKey, header, claims), keys, ISSUER, "convex", NOW)).toBeNull();
    expect(await verifyConvexToken(await sign(pair.privateKey, { alg: "HS256", kid: "k1" }, claims), keys, ISSUER, "convex", NOW)).toBeNull();
    expect(await verifyConvexToken(await sign(pair.privateKey, { alg: "RS256", kid: "k2" }, claims), keys, ISSUER, "convex", NOW)).toBeNull();
    expect(await verifyConvexToken(await sign(pair.privateKey, header, { ...claims, iss: "https://evil" }), keys, ISSUER, "convex", NOW)).toBeNull();
    expect(await verifyConvexToken(await sign(pair.privateKey, header, { ...claims, aud: "other" }), keys, ISSUER, "convex", NOW)).toBeNull();
    expect(await verifyConvexToken(await sign(pair.privateKey, header, { ...claims, exp: NOW / 1000 - 1 }), keys, ISSUER, "convex", NOW)).toBeNull();
    expect(await verifyConvexToken(await sign(pair.privateKey, header, { ...claims, exp: "later" }), keys, ISSUER, "convex", NOW)).toBeNull();
    expect(await verifyConvexToken(await sign(pair.privateKey, header, { ...claims, sub: 5 }), keys, ISSUER, "convex", NOW)).toBeNull();
    expect(await verifyConvexToken(await sign(pair.privateKey, header, { ...claims, sub: "" }), keys, ISSUER, "convex", NOW)).toBeNull();
    const good = await sign(pair.privateKey, header, claims);
    expect(await verifyConvexToken(`${good.split(".").slice(0, 2).join(".")}.%%%`, keys, ISSUER, "convex", NOW)).toBeNull();
    expect(await verifyConvexToken("a.b", keys, ISSUER, "convex", NOW)).toBeNull();
    expect(await verifyConvexToken("%%%.%%%.%%%", keys, ISSUER, "convex", NOW)).toBeNull();
  });

  test("a key in the set that isn't an RSA key gives nothing instead of throwing", async () => {
    const pair = await keyPair();
    const claims = { sub: "user123|session9", iss: ISSUER, aud: "convex", exp: NOW / 1000 + 60 };
    const token = await sign(pair.privateKey, { alg: "RS256" }, claims);
    await expect(verifyConvexToken(token, [{ kty: "EC", kid: "odd" }], ISSUER, "convex", NOW)).resolves.toBeNull();
  });
});
