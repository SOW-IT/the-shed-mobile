import { isSowStaffAddress } from "../shared/rollcallImport";

export const googleEmail = (
  profile: { email?: string | null; email_verified?: boolean | null },
  allowedDomain: string
): string => {
  const email = (profile.email ?? "").trim().toLowerCase();
  if (!email || profile.email_verified !== true) {
    throw new Error("Google hasn't verified this account's email, so it can't sign in");
  }
  if (isSowStaffAddress(email) && !email.endsWith(`@${allowedDomain}`)) {
    throw new Error(`Staff sign in with their ${allowedDomain} Google account`);
  }
  return email;
};
