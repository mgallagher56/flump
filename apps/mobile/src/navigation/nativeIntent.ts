import { isQuickActionKey, SplitLinkToken } from "@flump/api-contract";
import { PHONE } from "@flump/product";
import type { Href } from "expo-router";
import { closeOpenSheets } from "../components/SheetModal/openSheets";
import { loadSiteConfig } from "../config";
import { deviceSplitLink } from "../device/splitLink";
import { afterScheme, barePath } from "./appLink";
import { offBarPagePath } from "./linkedTab";
import { quickActionPath } from "./quickActions";

/**
 * Links the system opens the app with (`app/+native-intent.ts`, Expo Router). Android also opens the
 * app at the sign-in redirect, `flump://auth/callback`, while the browser sheet hands the same
 * address to the waiting sign-in. With the app already open, that copy is ignored, so the person
 * stays where they were: a `flump://` link opened while signed out then lands on its own screen
 * after sign-in (E12 S4). On a cold start it still opens the callback route, which goes home.
 *
 * The signed-out calculators (`/tools`, E12 S17) open only from the sign-in screen. A system link to
 * `flump://tools` or `flump://tools/<slug>` goes to the signed-in Calculators (`/page/tools`) or
 * tool (`/calculators/<slug>`) instead, so every `flump://` link still shows sign-in first when
 * signed out, as before S17.
 *
 * The money guides: web's `/learn` is the app's Money guides list, `flump://page/learn`, so a bare
 * `flump://learn` goes there; `flump://learn/<slug>` is already the guide's own route, but for
 * web's `/learn/help`, which is the app's `/page/moneyHelp`.
 *
 * The home screen widgets (F4): `flump://quick/<key>` opens that quick action's form, after sign-in
 * and the app lock like every other link. A key this build does not know opens Home.
 *
 * A page off the tab bar opens at `/page/<key>` from its short address too (`offBarPagePath`).
 *
 * A Group expenses share link (`https://<web app>/split/<secret>`, or `flump://split/<secret>`)
 * opens `/split` alone: the secret goes to the phone's secure store (`device/splitLink.ts`), so no
 * route, and nothing that reads one, ever holds it.
 */
const SIGN_IN_CALLBACK = /^auth\/callback(?:[/?#]|$)/;
const SIGNED_OUT_TOOLS = /^tools(?:\/([^/?#]+))?\/?(?:[?#].*)?$/;
const QUICK_ACTION = /^quick\/([^/?#]+)\/?(?:[?#].*)?$/;
const MONEY_HELP_PAGE = /^learn\/help\/?(?:[?#].*)?$/;
const LEARN_INDEX = /^learn\/?(?:[?#].*)?$/;
const SPLIT_PATH = "/split";

const WEBSITE = /^(https?:\/\/[^/?#]+)(.*)$/i;

/** The address with no `flump:`, in any case, since a share link may be typed by hand. */
const withoutScheme = (address: string) =>
  address.toLowerCase().startsWith(`${PHONE.scheme}:`)
    ? address.slice(PHONE.scheme.length + 1)
    : address;

function decoded(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/**
 * The share link in an address, however it is spelled: `rest` is what follows "split" (a secret, the
 * website's own "join", or nothing), and `ours` says it is the app's or our website's. Null for the
 * rest. Another website's never opens a group, but is still known, so its secret is in no route.
 */
function splitLinkIn(address: string): { rest: string; ours: boolean } | null {
  const [, origin, path] = WEBSITE.exec(address) ?? [];
  const segments = (path ?? withoutScheme(address))
    .replace(/[?#].*$/, "")
    .split("/")
    .map(decoded)
    .filter((segment) => segment !== "" && segment !== ".");
  const at = segments.findIndex((segment) => segment.toLowerCase() === "split");
  const rest = segments.slice(at + 1).join("/");
  if (at === -1 || (at > 0 && !SplitLinkToken.safeParse(rest).success)) {
    return null;
  }
  return {
    rest,
    ours:
      at === 0 && (origin === undefined || origin.toLowerCase() === loadSiteConfig()?.webAppOrigin),
  };
}

export function redirectSystemPath({
  path,
  initial,
}: {
  path: string;
  initial: boolean;
}): string | null {
  const page = barePath(path);
  if (!initial && SIGN_IN_CALLBACK.test(page)) {
    return null;
  }
  if (splitLinkIn(path)) {
    return SPLIT_PATH;
  }
  const tools = SIGNED_OUT_TOOLS.exec(page);
  if (tools) {
    return tools[1] ? `/calculators/${tools[1]}` : "/page/tools";
  }
  if (MONEY_HELP_PAGE.test(page)) {
    return "/page/moneyHelp";
  }
  if (LEARN_INDEX.test(page)) {
    return "/page/learn";
  }
  const quick = QUICK_ACTION.exec(page)?.[1];
  if (quick !== undefined) {
    return isQuickActionKey(quick) ? quickActionPath(quick) : "/";
  }
  return offBarPagePath(path) ?? path;
}

/**
 * For Expo Router: with the app open, the page waits until no sheet would cover it. A later link
 * takes the place of one still waiting.
 */
export async function openSystemPath(link: {
  path: string;
  initial: boolean;
}): Promise<string | null> {
  const shared = splitLinkIn(link.path);
  if (shared?.ours && shared.rest !== "" && shared.rest !== "join") {
    deviceSplitLink().open(SplitLinkToken.safeParse(shared.rest).data ?? null);
  }
  const path = redirectSystemPath(link);
  return path === null || link.initial || (await closeOpenSheets()) ? path : null;
}

/** A path from the app's root, which the router opens (or answers with its own "not found" page). */
export const isPagePath = (path: string): path is Extract<Href, string> => path.startsWith("/");

/** The page a `flump://` link or a share link opens, for a link that has to wait (the app lock); null: none. */
export function linkedPath(url: string): Extract<Href, string> | null {
  if (afterScheme(url) === null && !splitLinkIn(url)?.ours) {
    return null;
  }
  const path = redirectSystemPath({ path: url, initial: false });
  if (path === null) {
    return null;
  }
  const page = afterScheme(path);
  const opened = page === null ? path : `/${page}`;
  return isPagePath(opened) ? opened : null;
}
