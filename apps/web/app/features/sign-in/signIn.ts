/** What Flump's own sign-in page and its server share. */
import type { SignInEnd } from "~/features/auto-sign-out/signInLimits";
import { isSplitReturnPath } from "~/features/split-costs/splitCosts";
import { isAllowedReturnPath } from "./returnPaths";

export const SIGN_IN_PATH = "/sign-in";

/** Pages outside `/app` that send a signed-out person to sign in and want them back. */
const RETURN_PAGES: ReadonlySet<string> = new Set([
  "/household/join",
  "/plus/join",
  "/business/join",
  "/view",
]);
/** One person's figures shared with somebody. The address holds the access's id and no more. */
const VIEWED_PAGE = /^\/view\/[0-9a-f-]{36}$/;

/**
 * `value` when it is one of Flump's own pages that a sign-in may come back to, else `/app`. Never
 * another site: the value is read as a path on a made-up host and must still be on it afterwards.
 */
export function returnPathOr(value: unknown): string {
  if (
    typeof value !== "string" ||
    value.length > 500 ||
    !URL.canParse(value, "https://app.invalid")
  ) {
    return "/app";
  }
  const { origin, pathname, search } = new URL(value, "https://app.invalid");
  const known =
    pathname === "/app" ||
    pathname.startsWith("/app/") ||
    RETURN_PAGES.has(pathname) ||
    VIEWED_PAGE.test(pathname) ||
    isAllowedReturnPath(`${pathname}${search}`) ||
    isSplitReturnPath(`${pathname}${search}`);
  return origin === "https://app.invalid" && known ? `${pathname}${search}` : "/app";
}

export function signInPathFor(returnTo: string, why?: SignInEnd | null): string {
  return `${SIGN_IN_PATH}?${new URLSearchParams({
    returnTo: returnPathOr(returnTo),
    ...(why && { ended: why }),
  })}`;
}
