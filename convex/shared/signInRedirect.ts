import { env } from "../environment";

const LOCAL = [
  /^https?:\/\/localhost(:\d+)?(\/|$|\?)/,
  /^exp:\/\/(localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(:\d+)?([/?]|$)/,
];

const APP_SCHEMES = ["theshedmobile://", "theshedmobilestaging://"];

const isAt = (address: string, site: string) =>
  address === site || address.startsWith(`${site}/`) || address.startsWith(`${site}?`);

/** Where to send someone after they sign in: the hosted app, this app on a phone, or a developer's own machine. */
export const signInRedirect = (redirectTo: string): string => {
  const sites = [env("SITE_URL"), env("APP_URL")]
    .map((url) => url?.replace(/\/+$/, ""))
    .filter((url): url is string => !!url);
  if (redirectTo.startsWith("/") && !redirectTo.startsWith("//")) {
    return `${sites[0] ?? ""}${redirectTo}`;
  }
  if (
    sites.some((site) => isAt(redirectTo, site)) ||
    APP_SCHEMES.some((scheme) => redirectTo.startsWith(scheme)) ||
    LOCAL.some((pattern) => pattern.test(redirectTo))
  ) {
    return redirectTo;
  }
  throw new Error(`Invalid redirectTo: ${redirectTo}`);
};
