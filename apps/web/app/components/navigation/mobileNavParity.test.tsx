// @vitest-environment node
import { fileURLToPath } from "node:url";
import { FEATURE_KEYS, OWN_PAGE_KEYS, SETTINGS_SWITCH_KEYS } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import { Ellipsis, webGlyphs } from "@flump/icons/web";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Minus,
  Search,
  X,
} from "lucide-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";
import enCommon from "../../../public/locales/en/common.json";
import { featureGroups } from "./AllFeatures/featureGroups";
import { areaTabsFor, buildNavManifest } from "./buildNavManifest";
import {
  AUTH_NAV_ROUTES,
  BUSINESS_BAR_TABS,
  BUSINESS_NAV_ROUTES,
  DEFAULT_BOTTOM_BAR_TABS,
  filterNavRoutes,
  MENU_FOOTER_ROUTES,
} from "./navConfig";
import type { NavRouteFacts, NavRouteItem } from "./navConfig";

/**
 * The mobile app's tab bar, sidebar and More grid mirror web's navigation (E12 S4, plan 9.7). The app keeps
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
}
interface MobileNav {
  BUSINESS_TABS: ReadonlyArray<MobileTab>;
  BUSINESS_PAGES: ReadonlyArray<MobilePage>;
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
    };
interface MobileSwitches {
  areaPagesFor(
    key: string,
    enabledPages: ReadonlyArray<string> | null | undefined,
    facts?: { features?: ReadonlyArray<string> | null },
  ): { label: string; pages: ReadonlyArray<MobilePage & { shortLabel?: string }> } | undefined;
  moreEntries(
    enabledPages: ReadonlyArray<string> | null | undefined,
    facts?: { selfEmployed?: boolean; features?: ReadonlyArray<string> | null },
  ): Array<MobileEntry>;
  featureGroups(
    enabledPages: ReadonlyArray<string> | null | undefined,
    facts?: { features?: ReadonlyArray<string> | null; country?: string | null },
  ): ReadonlyArray<{
    key: string;
    label: string;
    pages: ReadonlyArray<{ key: string; label: string; icon: string; comingSoon?: boolean }>;
  }>;
}

const loadMobile = async () => {
  const nav = (await import(
    /* @vite-ignore */ fileURLToPath(new URL("navItems.ts", MOBILE_NAV))
  )) as MobileNav;
  const icons = (await import(
    /* @vite-ignore */ fileURLToPath(new URL("../components/Icon/directionShapes.ts", MOBILE_NAV))
  )) as {
    DIRECTION_SHAPES: Record<string, ReadonlyArray<string>>;
  };
  const switches = (await import(
    /* @vite-ignore */ fileURLToPath(new URL("pageSwitches.ts", MOBILE_NAV))
  )) as MobileSwitches;
  return { ...nav, ...switches, DIRECTION_SHAPES: icons.DIRECTION_SHAPES };
};

const EN: Record<string, string> = enCommon;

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
      expect(lucideIcon(mobile.icon)).toBe(tab.icon);
    });
    const more = TABS.at(-1);
    // buildBottomBarItems: label "more" (no locale entry, so its fallback), the Ellipsis icon.
    expect([more.label, lucideIcon(more.icon)]).toEqual(["More", Ellipsis]);
  });

  it("has web's bar for the business, then More", async () => {
    const { BUSINESS_TABS } = await loadMobile();
    expect(
      BUSINESS_TABS.map((tab) => [tab.key, tab.label, tab.webRoute, lucideIcon(tab.icon)]),
    ).toEqual([
      ...BUSINESS_BAR_TABS.map((tab) => [tab.key, EN[tab.labelKey], tab.to, tab.icon]),
      ["more", "More", undefined, Ellipsis],
    ]);
  });

  it("has the rest of web's menu for the business under its More", async () => {
    const { BUSINESS_PAGES } = await loadMobile();
    expect(
      BUSINESS_PAGES.map((page) => [page.label, page.webRoute, lucideIcon(page.icon)]),
    ).toEqual(
      BUSINESS_NAV_ROUTES.slice(BUSINESS_BAR_TABS.length).map((page) => [
        EN[page.key],
        page.route,
        page.icon,
      ]),
    );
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
          })),
        }
      : {
          kind: "row",
          key: entry.key,
          label: entry.label,
          webRoute: entry.webRoute,
          icon: lucideIcon(entry.icon),
        },
  );

const pageOf = (route: NavRouteItem) => ({
  key: route.key,
  label: EN[route.label ?? route.key],
  webRoute: route.route,
  icon: route.icon,
});

/**
 * Web's navigation that the app has not taken yet (feature review names, December 2026): the
 * Mortgage estimates page in Debt and borrowing, and the Settings page's own route. Web's old routes
 * still land in the right place (`app.profile.tsx` redirects `?tab=ai_connections`). The app
 * lists the estimates in More's grid but not yet in the sidebar; the last test of
 * the block below fails once it does, so these are then removed.
 */
const APP_CATCHING_UP_PAGES: ReadonlySet<string> = new Set(["mortgageEstimates"]);
const APP_CATCHING_UP_ROUTES = {
  "/app/settings": "/app/profile",
} as const;
const isCatchingUpRoute = (route: string): route is keyof typeof APP_CATCHING_UP_ROUTES =>
  Object.hasOwn(APP_CATCHING_UP_ROUTES, route);
const appRouteFor = (webRoute: string | undefined): string | undefined =>
  webRoute !== undefined && isCatchingUpRoute(webRoute)
    ? APP_CATCHING_UP_ROUTES[webRoute]
    : webRoute;

/** A page in an area's row, as both apps draw it. */
const rowPage = (page: { label: string; shortLabel?: string; webRoute: string }) => ({
  label: page.label,
  shortLabel: page.shortLabel,
  webRoute: page.webRoute,
});

/** `AUTH_NAV_ROUTES` without the pages the app has not taken yet. */
const routesTheAppHas = AUTH_NAV_ROUTES.map((route) =>
  route.children
    ? { ...route, children: route.children.filter((c) => !APP_CATCHING_UP_PAGES.has(c.key)) }
    : route,
);

/**
 * Web lists a chosen page whose area is closed, marked "Coming soon". The phone leaves it out: both
 * app stores refuse unfinished parts (docs/audit/plans/decisions/2026-12-23-app-stores.md). So the
 * phone treats every page as web treats one listed only once its area is open.
 */
const openOnly = (routes: Array<NavRouteItem>, { features }: NavRouteFacts) =>
  features
    ? routes.map((route) => ({
        ...route,
        children: route.children?.map((child) => ({ ...child, onlyOnceOpen: true })),
      }))
    : routes;

type MobileGrid = ReturnType<MobileSwitches["featureGroups"]>;

/** More's grid as a person reads it: each heading, and each tile's name and icon. */
const gridOf = (groups: MobileGrid) =>
  groups.map((group) => ({
    label: group.label,
    pages: group.pages.map((page) => ({
      label: page.label,
      icon: lucideIcon(page.icon),
    })),
  }));

/** Web's areas for a stored page list, less the closed pages, as the tablet sidebar lists them. */
const drawerFor = (enabled: Array<string>, facts: NavRouteFacts = {}) =>
  filterNavRoutes(openOnly(routesTheAppHas, facts), enabled, facts).map((route) =>
    route.children
      ? {
          kind: "group",
          key: route.key,
          label: EN[route.key],
          pages: route.children.map(pageOf),
        }
      : { kind: "row", ...pageOf(route) },
  );

describe("the mobile areas mirror web's menu", () => {
  /**
   * Every subset of the pages and the switches that are not pages (landlord, invoicing, Group
   * expenses, Business), stored as web stores them: the following page (Retirement) is never
   * switched on its own, so it is left out, as Profile and onboarding write the list. 2^11 lists,
   * the empty one included.
   */
  const SWITCHABLE: Array<string> = [
    ...new Set<string>([...OWN_PAGE_KEYS, ...SETTINGS_SWITCH_KEYS]),
  ];
  const ALL_LISTS: Array<Array<string>> = Array.from(
    { length: 2 ** SWITCHABLE.length },
    (_, mask) => SWITCHABLE.filter((_key, bit) => (mask >> bit) & 1),
  );

  it("lists every switchable page of web's (and no other) in its pages and footer", async () => {
    const { moreEntries } = await loadMobile();
    // With every page and switch on, the areas reach every switchable page.
    // The invoicing switch is on, so Work log and invoicing shows whatever the main work is.
    for (const selfEmployed of [false, true]) {
      expect(pageKeys(moreEntries(SWITCHABLE, { selfEmployed })).sort()).toEqual(
        // Accounts is a row of its own, not a page of an area. Group expenses and Business show only
        // once open.
        [
          "budget",
          "debt",
          "invoicing",
          "mortgage",
          "pension",
          "retirement",
          "savings",
          "takeHome",
          "tax",
        ].sort(),
      );
    }
    expect(SWITCHABLE.length).toBe(11);
    expect(ALL_LISTS).toHaveLength(2048);
  });

  const EARLY_ACCESS: ReadonlyArray<FeatureKey> = ["pay", "budget", "calculators", "checkIn"];
  const FACT_CASES: ReadonlyArray<readonly [string, NavRouteFacts]> = [
    ["flags unknown", {}],
    // Early access (rollout plan stage 1): the phone leaves out the other chosen pages.
    ["early access", { features: EARLY_ACCESS }],
    // With every flag known to be on, Group expenses and Business are there too (they show only once open).
    ["every flag on", { features: FEATURE_KEYS }],
  ];

  it.each(
    ALL_LISTS.flatMap((list) =>
      FACT_CASES.map(
        ([factLabel, facts]) => [list.join(",") || "(empty)", factLabel, list, facts] as const,
      ),
    ),
  )("has the menu's groups and rows for %s (%s)", async (_name, _factLabel, list, facts) => {
    const { moreEntries } = await loadMobile();
    expect(mobileFor(moreEntries(list, facts))).toEqual(drawerFor(list, facts));
    // The app's self-employed fact no longer decides anything (owner, 16 Dec 2026).
    expect(mobileFor(moreEntries(list, { ...facts, selfEmployed: true }))).toEqual(
      drawerFor(list, facts),
    );
  });

  it.each(FACT_CASES)(
    "lists web's row of pages in every area, less the closed ones, for every list (%s)",
    async (_name, facts) => {
      const { areaPagesFor } = await loadMobile();
      const t = ((key: string) => EN[key] ?? key) as Parameters<typeof areaTabsFor>[0];
      const pages = AUTH_NAV_ROUTES.flatMap((area) => area.children ?? []);
      for (const list of ALL_LISTS) {
        const items = buildNavManifest({
          signedIn: true,
          t,
          enabledPages: list,
          features: facts.features,
        });
        for (const page of pages) {
          const web = areaTabsFor(t, items, page.route ?? "");
          const key = page.key === "mortgageEstimates" ? "mortgage-estimates" : page.key;
          const mobile = areaPagesFor(key, list, facts);
          const open = (web?.items ?? []).filter((item) => item.badge === undefined);
          // Nothing to choose between with one page left, nor beside a page that is closed.
          const drawn = open.length > 1 && open.some((item) => item.href === page.route);
          expect([list, key, mobile?.label, mobile?.pages.map(rowPage)]).toEqual([
            list,
            key,
            drawn ? web?.label : undefined,
            drawn ? open.map((item) => rowPage({ ...item, webRoute: item.href })) : undefined,
          ]);
        }
      }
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
      expect(mobileFor(moreEntries(list, { selfEmployed }))).toEqual(drawerFor([]));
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

  it("ends with the drawer's footer rows: Accounts, Calculators, Money guides, the help page and Settings", async () => {
    const { MORE_FOOTER } = await loadMobile();
    expect(MORE_FOOTER.map((p) => ({ ...p, icon: lucideIcon(p.icon) }))).toEqual(
      MENU_FOOTER_ROUTES.map((route) => {
        const page = pageOf(route);
        return { ...page, webRoute: appRouteFor(page.webRoute) };
      }),
    );
  });

  it.each(FACT_CASES)(
    "fills More's grid as web's All features grid, less the closed pages, then its own account pages (%s)",
    async (_label, facts) => {
      const app = await loadMobile();
      for (const list of ALL_LISTS) {
        for (const country of [undefined, "GB", "IE"]) {
          const webFacts = { features: facts.features, country };
          const areas = filterNavRoutes(openOnly(AUTH_NAV_ROUTES, webFacts), list, webFacts);
          const areaKeys = new Set(AUTH_NAV_ROUTES.map((area) => area.key));
          const [everyday, ...others] = featureGroups([], webFacts).filter(
            (group) => !areaKeys.has(group.key),
          );
          const rebuilt = [
            {
              key: everyday.key,
              pages: [
                ...everyday.pages.filter((page) => ["home", "accounts"].includes(page.key)),
                ...areas.filter((area) => !area.children),
              ],
            },
            ...areas.flatMap(({ key, children }) => (children ? [{ key, pages: children }] : [])),
            ...others,
          ];
          // With no area closed the two grids are the same, so web's is compared as it is.
          const closed = FEATURE_KEYS.some((key) => facts.features?.includes(key) === false);
          const web = closed ? rebuilt : featureGroups(list, webFacts);
          expect([list, country, gridOf(app.featureGroups(list, { ...facts, country }))]).toEqual([
            list,
            country,
            [
              ...web.map((group) => ({
                label: EN[group.key],
                pages: group.pages
                  .filter((page) => !page.comingSoon)
                  .map((page) => ({ label: EN[page.label ?? page.key], icon: page.icon })),
              })),
              // Web keeps Profile and Settings in its profile menu (owner, 25 Dec 2026). The phone has
              // no such menu, so More lists them, with its own Imports page.
              {
                label: EN.yourAccount,
                pages: [
                  { label: EN.profile, icon: lucideIcon("user-round") },
                  { label: EN.settings, icon: lucideIcon("settings") },
                  ...((facts.features?.includes("connectAi") ?? true)
                    ? [{ label: "Imports", icon: lucideIcon("list-checks") }]
                    : []),
                ],
              },
            ],
          ]);
        }
      }
    },
  );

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
  ["arrow-right", ArrowRight],
  ["chevron-up", ChevronUp],
  ["chevron-down", ChevronDown],
  ["check", Check],
  ["x", X],
  ["minus", Minus],
  ["search", Search],
] as const;

describe("the mobile direction glyphs are lucide's", () => {
  it("covers exactly the direction glyphs the app draws", async () => {
    const { DIRECTION_SHAPES } = await loadMobile();
    expect(Object.keys(DIRECTION_SHAPES).sort()).toEqual(LUCIDE_DIRECTION.map(([n]) => n).sort());
  });

  it.each(LUCIDE_DIRECTION)("%s draws the same shapes", async (name, icon) => {
    const { DIRECTION_SHAPES } = await loadMobile();
    const markup = renderToStaticMarkup(createElement(icon));
    const inner = markup
      .replace(/^<svg[^>]*>/, "")
      .replace(/<\/svg>$/, "")
      .replace(
        '<circle cx="11" cy="11" r="8"></circle>',
        '<path d="M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0"></path>',
      );
    const mobile = (DIRECTION_SHAPES[name] ?? []).map((d) => `<path d="${d}"></path>`).join("");
    expect(mobile).toBe(inner);
  });
});
