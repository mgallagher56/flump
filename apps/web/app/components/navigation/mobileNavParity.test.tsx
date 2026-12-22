// @vitest-environment node
import { fileURLToPath } from "node:url";
import { FEATURE_KEYS } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import { Ellipsis, webGlyphs } from "@flump/icons/web";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Minus } from "lucide-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";
import { withoutBarPages } from "~/components/structure/header/MobileNavDrawer/MobileNavDrawer";
import {
  ALL_PAGE_KEYS,
  FOLLOWING_PAGE_KEYS,
  isPageEnabled,
  SECTION_ONLY_KEYS,
} from "~/utils/pageConfig";
import enCommon from "../../../public/locales/en/common.json";
import {
  AUTH_NAV_ROUTES,
  DEFAULT_BOTTOM_BAR_TABS,
  DRAWER_FOOTER_ROUTES,
  filterNavRoutes,
} from "./navConfig";
import type { NavRouteFacts, NavRouteItem } from "./navConfig";

/**
 * The mobile app's tab bar and More list mirror web's navigation (E12 S4, plan 9.7). The app keeps
 * plain data (`apps/mobile/src/navigation`), because this file's sources import React glyphs and
 * web-only types; this test, run by web's suite so a web-only change fails at once, pins the copy.
 * The mobile files sit outside this project, so they are loaded by path rather than imported.
 */
const MOBILE_NAV = new URL("../../../../mobile/src/navigation/", import.meta.url);

interface MobileTab {
  key: string;
  label: string;
  icon: string;
  webRoute?: string;
}
interface MobilePage {
  key: string;
  label: string;
  icon: string;
  webRoute: string;
  comingSoon?: boolean;
}
interface MobileNav {
  TABS: ReadonlyArray<MobileTab>;
  MORE_FOOTER: ReadonlyArray<MobilePage>;
}
type MobileEntry =
  | { kind: "group"; key: string; label: string; pages: ReadonlyArray<MobilePage> }
  | {
      kind: "row";
      key: string;
      label: string;
      icon: string;
      webRoute: string;
      pageKey: string;
      comingSoon?: boolean;
    };
interface MobileSwitches {
  moreEntries(
    enabledPages: ReadonlyArray<string> | null | undefined,
    barPageKeys?: ReadonlySet<string>,
    facts?: { selfEmployed?: boolean; features?: ReadonlyArray<string> | null },
  ): Array<MobileEntry>;
  isPageEnabled(enabledPages: ReadonlyArray<string> | null | undefined, key: string): boolean;
}

const loadMobile = async () => {
  const nav = (await import(
    /* @vite-ignore */ fileURLToPath(new URL("navItems.ts", MOBILE_NAV))
  )) as MobileNav;
  const icons = (await import(
    /* @vite-ignore */ fileURLToPath(new URL("directionShapes.ts", MOBILE_NAV))
  )) as {
    DIRECTION_SHAPES: Record<string, ReadonlyArray<string>>;
  };
  const switches = (await import(
    /* @vite-ignore */ fileURLToPath(new URL("pageSwitches.ts", MOBILE_NAV))
  )) as MobileSwitches;
  return { ...nav, ...switches, DIRECTION_SHAPES: icons.DIRECTION_SHAPES };
};

const EN: Record<string, string> = enCommon;

/**
 * Tab icons the app draws differently on purpose, by the app's icon name. Pay: web gives Pay and
 * Calculators the same calculator, which the device check found confusing in the app's More list
 * beside the tab bar (coordinator, 26 November 2026). Web keeps its icon until its phone
 * screenshots are redone.
 */
const ICON_EXCEPTIONS: Readonly<Record<string, string>> = { taxAndPay: "banknote" };

const pascalOf = (name: string) =>
  name.replaceAll(/(^|-)(\w)/g, (_m, _dash, c: string) => c.toUpperCase());

/** "piggy-bank" -> the PiggyBank stamp glyph (@flump/icons, named as the lucide glyph). */
const lucideIcon = (name: string) => (webGlyphs as Record<string, unknown>)[pascalOf(name)];

/**
 * The app does not read `phoneTabs` yet (it follows in its own change), so its tab bar is web's
 * default bar: the one web shows with nothing saved and signed out.
 */
describe("the mobile tab bar mirrors DEFAULT_BOTTOM_BAR_TABS plus More", () => {
  it("has web's default tabs in order, with the same key, label, route and icon, then More", async () => {
    const { TABS } = await loadMobile();
    expect(TABS.map((t) => t.key)).toEqual([...DEFAULT_BOTTOM_BAR_TABS.map((t) => t.key), "more"]);
    DEFAULT_BOTTOM_BAR_TABS.forEach((tab, i) => {
      const mobile = TABS[i];
      // The bar shows the locale string for the tab's label key (buildBottomBarItems).
      expect(mobile.label).toBe(EN[tab.labelKey]);
      expect(mobile.webRoute).toBe(tab.to);
      const exception = ICON_EXCEPTIONS[tab.key];
      expect(exception ?? lucideIcon(mobile.icon)).toBe(exception ? mobile.icon : tab.icon);
    });
    const more = TABS.at(-1);
    // buildBottomBarItems: label "more" (no locale entry, so its fallback), the Ellipsis icon.
    expect([more.label, lucideIcon(more.icon)]).toEqual(["More", Ellipsis]);
  });
});

const pageKeys = (entries: Array<MobileEntry>) =>
  entries.flatMap((e) => (e.kind === "group" ? e.pages.map((p) => p.key) : [e.pageKey]));

const mobileFor = (entries: Array<MobileEntry>) =>
  entries.map((entry) =>
    entry.kind === "group"
      ? {
          kind: "group",
          key: entry.key,
          label: entry.label,
          pages: entry.pages.map((p) => ({
            key: p.key,
            label: p.label,
            webRoute: p.webRoute,
            icon: lucideIcon(p.icon),
            comingSoon: Boolean(p.comingSoon),
          })),
        }
      : {
          kind: "row",
          key: entry.key,
          label: entry.label,
          webRoute: entry.webRoute,
          icon: lucideIcon(entry.icon),
          comingSoon: Boolean(entry.comingSoon),
        },
  );

const pageOf = (route: NavRouteItem) => ({
  key: route.key,
  label: EN[route.label ?? route.key],
  webRoute: route.route,
  icon: route.icon,
});

/** A drawer page as `pageOf`, with its "Coming soon" mark. */
const markedPageOf = (route: NavRouteItem) => ({
  ...pageOf(route),
  comingSoon: Boolean(route.comingSoon),
});

/**
 * Web's navigation that the app has not taken yet (feature review names, December 2026): the
 * Mortgage estimates page in Debt and borrowing, and the Settings page's own route. Web's old routes
 * still land in the right place (`app.profile.tsx` redirects `?tab=ai_connections`). The app
 * follows in its own change; the last test below fails once it has, so these are then removed.
 */
const APP_CATCHING_UP_PAGES: ReadonlySet<string> = new Set(["mortgageEstimates"]);
const APP_CATCHING_UP_ROUTES = {
  "/app/settings": "/app/profile",
  "/app/settings?tab=connect-ai": "/app/profile?tab=ai_connections",
} as const;
const isCatchingUpRoute = (route: string): route is keyof typeof APP_CATCHING_UP_ROUTES =>
  Object.hasOwn(APP_CATCHING_UP_ROUTES, route);
const appRouteFor = (webRoute: string | undefined): string | undefined =>
  webRoute !== undefined && isCatchingUpRoute(webRoute)
    ? APP_CATCHING_UP_ROUTES[webRoute]
    : webRoute;

/** `AUTH_NAV_ROUTES` without the pages the app has not taken yet. */
const routesTheAppHas = AUTH_NAV_ROUTES.map((route) =>
  route.children
    ? { ...route, children: route.children.filter((c) => !APP_CATCHING_UP_PAGES.has(c.key)) }
    : route,
);

/** Web's phone drawer for a stored page list, as `MobileNavDrawer` builds it when signed in. */
const drawerFor = (enabled: Array<string>, facts: NavRouteFacts = {}) =>
  withoutBarPages(filterNavRoutes(routesTheAppHas, enabled, isPageEnabled, facts)).map((route) =>
    route.children
      ? {
          kind: "group",
          key: route.key,
          label: EN[route.key],
          pages: route.children.map(markedPageOf),
        }
      : { kind: "row", ...markedPageOf(route) },
  );

describe("the mobile More list mirrors the phone drawer", () => {
  /**
   * Every subset of the switchable pages and the section switches that are not pages (landlord,
   * invoicing), stored as web stores them: the following page (Retirement) is never switched on
   * its own, so it is left out, as Profile and onboarding write the list. 2^9 lists, the empty one
   * included.
   */
  const SWITCHABLE: Array<string> = [
    ...ALL_PAGE_KEYS.filter((key) => !(key in FOLLOWING_PAGE_KEYS)),
    ...SECTION_ONLY_KEYS,
  ];
  const ALL_LISTS: Array<Array<string>> = Array.from(
    { length: 2 ** SWITCHABLE.length },
    (_, mask) => SWITCHABLE.filter((_key, bit) => (mask >> bit) & 1),
  );

  it("lists every switchable page of web's (and no other) in its pages and footer", async () => {
    const { moreEntries } = await loadMobile();
    // With every page and switch on, More reaches every switchable page the tab bar does not.
    // The invoicing switch is on, so Work log and invoicing shows whatever the main work is.
    for (const selfEmployed of [false, true]) {
      expect(pageKeys(moreEntries(SWITCHABLE, undefined, { selfEmployed })).sort()).toEqual(
        // Savings is a default tab (12 Dec 2026); Accounts is a footer row, not a page group.
        ["debt", "invoicing", "mortgage", "pension", "retirement", "tax"].sort(),
      );
    }
    expect(SWITCHABLE.length).toBe(9);
    expect(ALL_LISTS).toHaveLength(512);
  });

  const EARLY_ACCESS: ReadonlyArray<FeatureKey> = ["pay", "budget", "calculators", "checkIn"];
  const FACT_CASES: ReadonlyArray<readonly [string, NavRouteFacts]> = [
    ["flags unknown", {}],
    // Early access (rollout plan stage 1): the other chosen pages are listed "Coming soon".
    ["early access", { features: EARLY_ACCESS }],
    // With every flag known to be on, Group expenses is there too (it shows only once it is open).
    ["every flag on", { features: FEATURE_KEYS }],
  ];

  it.each(
    ALL_LISTS.flatMap((list) =>
      FACT_CASES.map(
        ([factLabel, facts]) => [list.join(",") || "(empty)", factLabel, list, facts] as const,
      ),
    ),
  )(
    "has the drawer's groups and rows, without the tab bar's, for %s (%s)",
    async (_name, _factLabel, list, facts) => {
      const { moreEntries } = await loadMobile();
      expect(mobileFor(moreEntries(list, undefined, facts))).toEqual(drawerFor(list, facts));
      // The app's self-employed fact no longer decides anything (owner, 16 Dec 2026).
      expect(mobileFor(moreEntries(list, undefined, { ...facts, selfEmployed: true }))).toEqual(
        drawerFor(list, facts),
      );
    },
  );

  it.each([
    ["missing", undefined, false],
    ["null", null, false],
    ["missing", undefined, true],
    ["null", null, true],
  ] as const)(
    "a %s list reads as the default set, Self Assessment off (selfEmployed=%s)",
    async (_name, list, selfEmployed) => {
      const { moreEntries } = await loadMobile();
      // Web's drawer reads a missing list as [] (`profile.enabledPages || []`): the default set.
      expect(mobileFor(moreEntries(list, undefined, { selfEmployed }))).toEqual(drawerFor([]));
      const defaultKeys = drawerFor([]).flatMap((e) =>
        "pages" in e ? e.pages.map((p) => p.key) : [],
      );
      expect(defaultKeys).not.toContain("tax");
      expect(defaultKeys).not.toContain("invoicing");
    },
  );

  it("ignores keys it does not know, as web's drawer does", async () => {
    const { moreEntries } = await loadMobile();
    for (const list of [
      ["forecast"],
      ["forecast", "tax"],
      ["retirement"],
      ["retirement", "pension"],
    ]) {
      expect(mobileFor(moreEntries(list))).toEqual(drawerFor(list));
    }
  });

  it.each([...ALL_LISTS, ["retirement"], ["forecast"]].map((l) => [l.join(",") || "(empty)", l]))(
    "agrees with web's isPageEnabled for every page key and section switch, for %s",
    async (_name, list) => {
      const { isPageEnabled: mobileIsPageEnabled } = await loadMobile();
      for (const key of [...ALL_PAGE_KEYS, ...SECTION_ONLY_KEYS]) {
        expect([key, mobileIsPageEnabled(list, key)]).toEqual([key, isPageEnabled(list, key)]);
      }
    },
  );

  it("ends with the drawer's footer rows: Accounts, Settings, Connect AI, Calculators and Money guides", async () => {
    const { MORE_FOOTER } = await loadMobile();
    expect(MORE_FOOTER.map((p) => ({ ...p, icon: lucideIcon(p.icon) }))).toEqual(
      DRAWER_FOOTER_ROUTES.map((route) => {
        const page = pageOf(route);
        return { ...page, webRoute: appRouteFor(page.webRoute) };
      }),
    );
  });

  it("still lacks what web changed ahead of it (remove each entry once the app has it)", async () => {
    const { MORE_FOOTER, moreEntries } = await loadMobile();
    const appRoutes = new Set(MORE_FOOTER.map((p) => p.webRoute));
    for (const [webRoute, appRoute] of Object.entries(APP_CATCHING_UP_ROUTES)) {
      expect([webRoute, appRoutes.has(appRoute)]).toEqual([webRoute, true]);
    }
    const appPages = new Set(pageKeys(moreEntries(SWITCHABLE)));
    for (const key of APP_CATCHING_UP_PAGES) {
      expect([key, appPages.has(key)]).toEqual([key, false]);
    }
  });
});

/**
 * The direction glyphs stay with lucide on every platform (G16): the app keeps them as plain path
 * data. Every other glyph the app draws comes from @flump/icons/native (M3), generated from the
 * same source files as web's, so only these need pinning here.
 */
const LUCIDE_DIRECTION = [
  ["chevron-right", ChevronRight],
  ["chevron-left", ChevronLeft],
  ["arrow-up", ArrowUp],
  ["arrow-down", ArrowDown],
  ["minus", Minus],
] as const;

describe("the mobile direction glyphs are lucide's", () => {
  it("covers exactly the direction glyphs the app draws", async () => {
    const { DIRECTION_SHAPES } = await loadMobile();
    expect(Object.keys(DIRECTION_SHAPES).sort()).toEqual(LUCIDE_DIRECTION.map(([n]) => n).sort());
  });

  it.each(LUCIDE_DIRECTION)("%s draws the same shapes", async (name, icon) => {
    const { DIRECTION_SHAPES } = await loadMobile();
    const markup = renderToStaticMarkup(createElement(icon));
    const inner = markup.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
    const mobile = (DIRECTION_SHAPES[name] ?? []).map((d) => `<path d="${d}"></path>`).join("");
    expect(mobile).toBe(inner);
  });
});
