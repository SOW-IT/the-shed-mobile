import Google, { type GoogleProfile } from "@auth/core/providers/google";
import { ConvexCredentials } from "@convex-dev/auth/providers/ConvexCredentials";
import { convexAuth, createAccount, retrieveAccount } from "@convex-dev/auth/server";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { internal } from "./_generated/api";
import { DataModel } from "./_generated/dataModel";
import {
  APPLE_AUDIENCES,
  APPLE_FALLBACK_NAME,
  APPLE_ISSUER,
  APPLE_JWKS_URL,
  assertNotOrgEmail,
  verifyAppleIdentityToken,
} from "./appleIdentity";
import { allowedDomain as resolveAllowedDomain } from "./model";
import { linkUserProfiles } from "./userLink";
import { env } from "./environment";
import { signInRedirect } from "./shared/signInRedirect";

const allowedDomain = resolveAllowedDomain();

const e2eAuthEnabled = env("E2E_AUTH_ENABLED") === "true";

const E2eLogin = ConvexCredentials<DataModel>({
  id: "e2e",
  authorize: async (credentials, ctx) => {
    if (env("E2E_AUTH_ENABLED") !== "true") {
      throw new Error("E2E auth is not enabled on this deployment");
    }
    const expected = env("E2E_AUTH_SECRET");
    // eslint-disable-next-line @typescript-eslint/no-base-to-string -- the sign-in screens send strings; String() keeps the coercion this has always had
    if (!expected || String(credentials.secret ?? "") !== expected) {
      throw new Error("Invalid E2E secret");
    }
    // eslint-disable-next-line @typescript-eslint/no-base-to-string -- the sign-in screens send strings; String() keeps the coercion this has always had
    const email = String(credentials.email ?? "")
      .toLowerCase()
      .trim();
    if (!email.endsWith(`@${allowedDomain}`)) {
      throw new Error(`Only ${allowedDomain} accounts can use E2E login`);
    }
    const existing = await retrieveAccount(ctx, {
      provider: "e2e",
      account: { id: email },
    }).catch(() => null);
    if (existing) return { userId: existing.user._id };
    const { user } = await createAccount(ctx, {
      provider: "e2e",
      account: { id: email },
      profile: {
        email,
        emailVerificationTime: Date.now(),
      },
      shouldLinkViaEmail: true,
    });
    return { userId: user._id };
  },
});

let appleJwks: ReturnType<typeof createRemoteJWKSet> | null = null;
const verifyAppleJwt = async (
  identityToken: string,
  audiences: string[]
): Promise<Record<string, unknown>> => {
  appleJwks ??= createRemoteJWKSet(new URL(APPLE_JWKS_URL));
  const { payload } = await jwtVerify(identityToken, appleJwks, {
    issuer: APPLE_ISSUER,
    audience: audiences,
  });
  return payload;
};

const AppleLogin = ConvexCredentials<DataModel>({
  id: "apple",
  authorize: async (credentials, ctx) => {
    // eslint-disable-next-line @typescript-eslint/no-base-to-string -- the sign-in screens send strings; String() keeps the coercion this has always had
    const identityToken = String(credentials.identityToken ?? "");
    const rawNonce =
      // eslint-disable-next-line @typescript-eslint/no-base-to-string -- the sign-in screens send strings; String() keeps the coercion this has always had
      credentials.rawNonce != null ? String(credentials.rawNonce) : undefined;
    const fullName =
      typeof credentials.fullName === "string" && credentials.fullName.trim()
        ? credentials.fullName.trim()
        : null;

    const { sub, email, emailVerified } = await verifyAppleIdentityToken(
      identityToken,
      rawNonce,
      APPLE_AUDIENCES,
      verifyAppleJwt
    );
    assertNotOrgEmail(email, allowedDomain);

    const existing = await retrieveAccount(ctx, {
      provider: "apple",
      account: { id: sub },
    }).catch(() => null);
    if (existing) {
      await ctx.runMutation(internal.account.fillFromApple, {
        userId: existing.user._id,
        email: emailVerified ? email : null,
        name: fullName,
      });
      return { userId: existing.user._id };
    }

    const { user } = await createAccount(ctx, {
      provider: "apple",
      account: { id: sub },
      profile: {
        name: fullName ?? email?.split("@")[0] ?? APPLE_FALLBACK_NAME,
        ...(email ? { email } : {}),
        ...(emailVerified ? { emailVerificationTime: Date.now() } : {}),
      },
      shouldLinkViaEmail: emailVerified && !!email,
    });
    return { userId: user._id };
  },
});

export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  callbacks: {
    redirect: async ({ redirectTo }) => signInRedirect(redirectTo),
    async afterUserCreatedOrUpdated(ctx, { userId }) {
      await linkUserProfiles(ctx, userId);
    },
  },
  providers: [
    Google<GoogleProfile>({
      authorization: { params: { hd: allowedDomain, prompt: "select_account" } },
      profile(profile) {
        const email = (profile.email ?? "").toLowerCase();
        if (!email.endsWith(`@${allowedDomain}`)) {
          throw new Error(`Only ${allowedDomain} Google accounts can sign in`);
        }
        return {
          id: profile.sub,
          name: profile.name,
          email,
          image: profile.picture,
        };
      },
    }),
    AppleLogin,
    ...(e2eAuthEnabled ? [E2eLogin] : []),
  ],
});
