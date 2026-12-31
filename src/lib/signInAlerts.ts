import { notify } from "./notify";

export const alertGoogleRejected = () =>
  notify("Google sign-in didn't work", "Try again. If you serve with SOW, use your sow.org.au Google account.");
