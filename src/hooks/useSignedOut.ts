import { useConvexAuth } from "convex/react";

/**
 * Whether nobody is signed in, once that's known. Someone signed in who has
 * no connection is still loading as far as Convex can tell, and isn't signed out.
 */
export const useSignedOut = (): boolean => {
  const { isLoading, isAuthenticated } = useConvexAuth();
  return !isLoading && !isAuthenticated;
};
