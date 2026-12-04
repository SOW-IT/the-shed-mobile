export type Jwk = JsonWebKey & { kid?: string };

const fromBase64Url = (text: string) => {
  const padded = text.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(text.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
};

const decodeJson = (text: string): unknown => {
  try {
    return JSON.parse(new TextDecoder().decode(fromBase64Url(text)));
  } catch {
    return null;
  }
};

type Header = { alg?: unknown; kid?: unknown };
type Claims = { sub?: unknown; iss?: unknown; aud?: unknown; exp?: unknown };

const audienceMatches = (aud: unknown, audience: string) => aud === audience || (Array.isArray(aud) && aud.includes(audience));

export const verifyConvexToken = async (token: string, keys: readonly Jwk[], issuer: string, audience: string, now: number): Promise<string | null> => {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [headerText, claimsText, signatureText] = parts;
  const header = decodeJson(headerText) as Header | null;
  const claims = decodeJson(claimsText) as Claims | null;
  if (!header || !claims || header.alg !== "RS256") return null;
  const jwk = keys.find((k) => header.kid === undefined || k.kid === header.kid);
  if (!jwk) return null;
  let key: CryptoKey;
  try {
    key = await crypto.subtle.importKey("jwk", { ...jwk, alg: "RS256", ext: true }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  } catch {
    return null;
  }
  const signed = new TextEncoder().encode(`${headerText}.${claimsText}`);
  let signature: Uint8Array<ArrayBuffer>;
  try {
    signature = fromBase64Url(signatureText);
  } catch {
    return null;
  }
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, signature, signed);
  if (!valid) return null;
  if (claims.iss !== issuer || !audienceMatches(claims.aud, audience)) return null;
  if (typeof claims.exp !== "number" || claims.exp * 1000 <= now) return null;
  if (typeof claims.sub !== "string") return null;
  const [userId] = claims.sub.split("|");
  return userId || null;
};
