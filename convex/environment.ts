import { isClosed } from "../shared/closedPlaces";

// Every environment variable the backend's functions read. Set them with
// `npx convex env set`; LAUNCH.md says which ones prod needs. The exception is
// CONVEX_SITE_URL: Convex sets it, and convex/auth.config.ts reads it directly
// because Convex reads that file apart from the functions. Tests may set
// process.env themselves to stage a variable.
export type EnvName =
  | "APPLE_KEY_ID"
  | "APPLE_PRIVATE_KEY"
  | "APPLE_TEAM_ID"
  | "APP_URL"
  | "AUTH_ALLOWED_DOMAIN"
  | "CONVEX_CLOUD_URL"
  | "E2E_AUTH_ENABLED"
  | "E2E_AUTH_SECRET"
  | "GOOGLE_ADMIN_IMPERSONATE"
  | "GOOGLE_CALENDAR_ID"
  | "GOOGLE_MAPS_API_KEY"
  | "GOOGLE_SA_CLIENT_EMAIL"
  | "GOOGLE_SA_PRIVATE_KEY"
  | "NIGHTLY_JOBS_PAUSED"
  | "PLAINS_SERVER_SECRET"
  | "RESEND_API_KEY"
  | "RESEND_FROM_EMAIL"
  | "SITE_URL"
  | "SPOTIFY_CLIENT_ID"
  | "SPOTIFY_CLIENT_SECRET"
  | "SPOTIFY_TOKEN_ENCRYPTION_KEY"
  | "VERIFY_RANDOM_SEED"
  | "YOUTUBE_API_KEY";

/** The variable's value, read at the call, so a test can set it first. */
export const env = (name: EnvName): string | undefined => process.env[name];

/**
 * Whether this backend refuses a place: one not open yet (shared/closedPlaces.ts). A check's throwaway backend, the only
 * kind with E2E_AUTH_ENABLED (never prod), lets its seeded fighters in to test it.
 */
export const shutTo = (place: string) => isClosed(place) && env("E2E_AUTH_ENABLED") !== "true";
