export const SIGNATURE_HEADER = "x-plains-signature";
export const SIGNED_AT_HEADER = "x-plains-at";
export const SIGNATURE_WINDOW_MS = 5 * 60_000;

const encoder = new TextEncoder();

const keyFor = (secret: string) => crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);

const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");

export const signBody = async (secret: string, body: string, at: number) => hex(await crypto.subtle.sign("HMAC", await keyFor(secret), encoder.encode(`${at}.${body}`)));

const sameText = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let differ = 0;
  for (let i = 0; i < a.length; i++) differ |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return differ === 0;
};

export const verifyBody = async (secret: string, body: string, at: string | null, signature: string | null, now: number) => {
  if (!secret || !at || !signature) return false;
  const when = Number(at);
  if (!Number.isFinite(when) || Math.abs(now - when) > SIGNATURE_WINDOW_MS) return false;
  return sameText(await signBody(secret, body, when), signature);
};

export const signedHeaders = async (secret: string, body: string, at: number) => ({
  "content-type": "application/json",
  [SIGNED_AT_HEADER]: `${at}`,
  [SIGNATURE_HEADER]: await signBody(secret, body, at),
});
