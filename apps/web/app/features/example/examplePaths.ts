import { EXAMPLE_ID_START } from "@flump/example/ids";

export const PUBLIC_AREAS_PATH = "/app/public-areas";

/** Pages that only show things, and the example's own notice. */
const OPEN_PAGES: ReadonlySet<string> = new Set([
  "/",
  "/app",
  "/app/accounts",
  "/app/accounts/history",
  "/app/budget",
  "/app/connect-ai",
  "/app/debt",
  "/app/mortgage",
  "/app/mortgage-estimates",
  "/app/pension",
  "/app/retirement",
  "/app/savings",
  "/app/take-home",
  "/example/not-saved",
]);

/** The calculators and guides, open to anybody. */
const OPEN_SECTIONS = ["/tools", "/learn"];
/** The browser's own reads and saves. The example answers the reads and refuses the saves. */
const API = "/api/";
const ACCOUNT = "/app/accounts/";

const withoutEndSlash = (pathname: string): string =>
  pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;

/** The page of one of an example's own accounts, and nothing below it. */
const isAccountPage = (path: string): boolean =>
  path.startsWith(`${ACCOUNT}${EXAMPLE_ID_START}`) && !path.slice(ACCOUNT.length).includes("/");

/** The page to choose an example on, whose action also switches and leaves. */
export const EXAMPLE_PATH = "/example";
/** What a page that is only a form or a setting shows instead. */
export const EXAMPLE_NOTICE_PATH = "/example/not-saved";

/**
 * Whether somebody looking around with an example can open this address. Every other one answers
 * them as it answers anyone signed out, so a new page is closed in an example until it is listed.
 */
export function opensInExample(pathname: string): boolean {
  const path = withoutEndSlash(pathname);
  return (
    OPEN_PAGES.has(path) ||
    isAccountPage(path) ||
    path === PUBLIC_AREAS_PATH ||
    path.startsWith(API) ||
    OPEN_SECTIONS.some((section) => path === section || path.startsWith(`${section}/`))
  );
}

/** The signed-in pages an example does not open. */
export const isClosedInExample = (pathname: string): boolean =>
  pathname.startsWith("/app/") && !opensInExample(pathname);

const HOST = "https://flump.invalid";

/** Where to go once an example is chosen: the page they were on when every example has it, or Home. */
export function exampleReturnPath(value: unknown): string {
  if (typeof value !== "string" || !URL.canParse(value, HOST)) {
    return "/";
  }
  const { origin, pathname, search } = new URL(value, HOST);
  const isRead = pathname.startsWith(API) || pathname === PUBLIC_AREAS_PATH;
  if (origin !== HOST || !opensInExample(pathname) || isRead) {
    return "/";
  }
  // One account belongs to one example.
  const path = withoutEndSlash(pathname);
  return isAccountPage(path) ? "/app/accounts" : `${pathname}${search}`;
}
