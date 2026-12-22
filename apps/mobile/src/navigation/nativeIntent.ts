import { isQuickActionKey } from "@flump/api-contract";
import type { Href } from "expo-router";
import { closeOpenSheets } from "../components/SheetModal/openSheets";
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
 */
const SIGN_IN_CALLBACK = /^(?:flump:\/\/\/?|\/)?auth\/callback(?:[/?#]|$)/;
const SIGNED_OUT_TOOLS = /^(?:flump:\/\/\/?|\/)?tools(?:\/([^/?#]+))?\/?(?:[?#].*)?$/;
const QUICK_ACTION = /^(?:flump:\/\/\/?|\/)?quick\/([^/?#]+)\/?(?:[?#].*)?$/;
const MONEY_HELP_PAGE = /^(?:flump:\/\/\/?|\/)?learn\/help\/?(?:[?#].*)?$/;
/** The app's own links alone: anything else that opens the app is not a page. */
const APP_LINK = /^flump:\/\/\/?/;
const LEARN_INDEX = /^(?:flump:\/\/\/?|\/)?learn\/?(?:[?#].*)?$/;

export function redirectSystemPath({
  path,
  initial,
}: {
  path: string;
  initial: boolean;
}): string | null {
  if (!initial && SIGN_IN_CALLBACK.test(path)) {
    return null;
  }
  const tools = SIGNED_OUT_TOOLS.exec(path);
  if (tools) {
    return tools[1] ? `/calculators/${tools[1]}` : "/page/tools";
  }
  if (MONEY_HELP_PAGE.test(path)) {
    return "/page/moneyHelp";
  }
  if (LEARN_INDEX.test(path)) {
    return "/page/learn";
  }
  const quick = QUICK_ACTION.exec(path)?.[1];
  if (quick !== undefined) {
    return isQuickActionKey(quick) ? quickActionPath(quick) : "/";
  }
  return path;
}

/**
 * For Expo Router: with the app open, the page waits until no sheet would cover it. A later link
 * takes the place of one still waiting.
 */
export async function openSystemPath(link: {
  path: string;
  initial: boolean;
}): Promise<string | null> {
  const path = redirectSystemPath(link);
  return path === null || link.initial || (await closeOpenSheets()) ? path : null;
}

/** A path from the app's root, which the router opens (or answers with its own "not found" page). */
const isPagePath = (path: string): path is Extract<Href, string> => path.startsWith("/");

/** The page a `flump://` link opens, for a link that has to wait (the app lock); null: none. */
export function linkedPath(url: string): Extract<Href, string> | null {
  if (!APP_LINK.test(url)) {
    return null;
  }
  const path = redirectSystemPath({ path: url, initial: false })?.replace(APP_LINK, "/");
  return path !== undefined && isPagePath(path) ? path : null;
}
