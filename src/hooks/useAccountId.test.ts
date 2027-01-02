import { expect, test, vi } from "vitest";

vi.mock("@convex-dev/auth/react", () => ({ useAuthToken: () => null }));
const { accountIdOf } = await import("./useAccountId");

const token = (claims: object) => `head.${btoa(JSON.stringify(claims)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "")}.sign`;

test("the account is the one the sign-in is for", () => {
  for (const id of ["a", "ab", "abc", "abcd"]) expect(accountIdOf(token({ sub: `${id}|session` }))).toBe(id);
  for (const none of [null, "", "nonsense", "a.b.c", token({}), token({ sub: "" })]) expect(accountIdOf(none)).toBeNull();
});
