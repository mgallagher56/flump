import type { FeatureKey } from "@flump/api-contract";
import { PAGE_WORDS } from "@flump/copy/help/appSearch";
import { SETTINGS } from "@flump/copy/settings";
import type { Href } from "expo-router";
import type { IconName } from "../components/Icon/iconNames";
import { CHECK_IN } from "../copy/checkIn";
import { featureGroups, isAreaOpen, isPageInClosedArea } from "./pageSwitches";
import type { MoreNavFacts } from "./pageSwitches";
import { tabKeyForPath } from "./phoneTabs";
import { TOOL_GROUPS } from "./toolGroups";
import { findTool } from "./toolItems";

export interface SearchPlace {
  readonly key: string;
  readonly title: string;
  readonly under: string;
  readonly icon: IconName;
  readonly words?: string;
  readonly line?: string;
  readonly weight?: number;
  readonly href?: Extract<Href, string>;
}

export interface SearchFacts extends Omit<MoreNavFacts, "hasBusiness"> {
  readonly enabledPages?: ReadonlyArray<string> | null;
  readonly features: ReadonlyArray<FeatureKey> | null;
  readonly household: boolean;
}

const CALCULATOR_WEIGHT = 0.4;

const wordsFor = (key: string): string => PAGE_WORDS[key] ?? "";

function settingsPlaces(facts: SearchFacts): Array<SearchPlace> {
  const rows: ReadonlyArray<{
    key: string;
    title: string;
    icon: IconName;
    href: Extract<Href, string>;
    shown?: boolean;
  }> = [
    {
      key: "preferences",
      title: SETTINGS.preferences,
      icon: "settings",
      href: "/settings/preferences",
    },
    {
      key: "whatYouUse",
      title: SETTINGS.whatYouUse,
      icon: "sliders-horizontal",
      href: "/page/whatYouUse",
    },
    { key: "phone", title: SETTINGS.phone, icon: "monitor", href: "/settings/phone" },
    {
      key: "connectAi",
      title: SETTINGS.connectAi,
      icon: "bot",
      href: "/page/connectAi",
      shown: !isPageInClosedArea("connectAi", facts),
    },
    {
      key: "plan",
      title: SETTINGS.plan,
      icon: "credit-card",
      href: "/settings/plan",
      shown: facts.features?.includes("plus") === true,
    },
    {
      key: "household",
      title: SETTINGS.household,
      icon: "users",
      href: "/settings/household",
      shown: facts.household,
    },
    { key: "data", title: SETTINGS.data, icon: "download", href: "/settings/data" },
  ];
  return rows.flatMap(({ shown = true, ...row }) =>
    shown ? [{ ...row, under: SETTINGS.title, words: wordsFor(row.key) }] : [],
  );
}

function calculatorPlaces(facts: SearchFacts, under: string): Array<SearchPlace> {
  return TOOL_GROUPS.flatMap(({ lead, rest }) => [lead, ...rest]).flatMap((entry) => {
    const tool = findTool(entry.slug);
    return tool && isAreaOpen(facts, "calculators")
      ? [
          {
            key: entry.slug,
            title: entry.title,
            under,
            icon: tool.icon,
            weight: CALCULATOR_WEIGHT,
            line: `${tool.title}. ${entry.description}`,
            href: `/calculators/${entry.slug}` as const,
          },
        ]
      : [];
  });
}

export function searchPlaces(facts: SearchFacts): ReadonlyArray<SearchPlace> {
  const pages = featureGroups(facts.enabledPages, facts).flatMap((group) =>
    group.pages.map(({ key, label, icon }) => ({
      key,
      title: label,
      under: group.label,
      icon,
      words: wordsFor(key),
    })),
  );
  const calculators = pages.find(({ key }) => key === "tools")?.title;
  return [
    ...pages,
    ...(isPageInClosedArea("checkIn", facts)
      ? []
      : [
          {
            key: "checkIn",
            title: CHECK_IN.title,
            under: pages.find(({ key }) => key === "accounts")?.title ?? "",
            icon: "calendar-check" as const,
            words: wordsFor("checkIn"),
            href: "/check-in" as const,
          },
        ]),
    {
      key: "security",
      title: SETTINGS.security,
      under: pages.find(({ key }) => key === "profile")?.title ?? "",
      icon: "key-round",
      words: `${wordsFor("security")} ${wordsFor("appLock")}`,
      href: "/settings/security",
    },
    ...settingsPlaces(facts),
    ...(calculators ? calculatorPlaces(facts, calculators) : []),
  ];
}

const OWN_PATHS: Readonly<Record<string, string>> = {
  home: "/",
  profile: "/profile",
  settings: "/settings",
  imports: "/imports",
  plans: "/plan-a-change",
  splitCosts: "/split-costs",
  business: "/business",
};

const pathOf = ({ key, href }: SearchPlace): string => href ?? OWN_PATHS[key] ?? `/page/${key}`;

export function placesAt(
  places: ReadonlyArray<SearchPlace>,
  paths: ReadonlyArray<string>,
): Array<SearchPlace> {
  const found = paths.flatMap((path) => {
    const tab = tabKeyForPath(path);
    const key = tab && path === `/${path.split("/")[1]}` ? tab : undefined;
    return places.find((place) => (key ? place.key === key : pathOf(place) === path)) ?? [];
  });
  return [...new Set(found)];
}
