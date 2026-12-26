type Session = {
  /** The saved sign-in is still being read or checked. */
  isLoading: boolean;
  isAuthenticated: boolean;
  /** There's a sign-in on this device, though the server may not have confirmed it yet. */
  hasToken: boolean;
};

/** Whether nobody is signed in or on the way to being: a sign-in still being confirmed isn't signed out. */
export const nobodySignedIn = ({ isLoading, isAuthenticated, hasToken }: Session): boolean =>
  !isLoading && !isAuthenticated && !hasToken;

/**
 * Whether the screen at `pathname` is only the app opening, so someone signed
 * out goes on to HOME_LINKS.opensSignedOut. A link to one reimbursement or tab
 * (`/?focus=…`, `/?tab=review`) is a page asked for. Someone who was signed in
 * since the app opened has signed out, and stays with where that leaves them.
 */
export const opensSignedOut = (
  session: Session,
  pathname: string,
  params: Readonly<Record<string, unknown>>,
  wasSignedIn: boolean
): boolean =>
  nobodySignedIn(session) && !wasSignedIn && pathname === "/" && !params.focus && typeof params.tab !== "string";
