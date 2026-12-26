import { featureAllowedInCountry, usesUkRules } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import { PAGE_WORDS, TOPIC_LOOK } from "@flump/copy/help/appSearch";
import { HELP_TOPICS } from "@flump/copy/help/article";
import type { HelpArticle } from "@flump/copy/help/article";
import { openHelpArticles } from "@flump/copy/help/articles";
import {
  Banknote,
  Bot,
  ClipboardList,
  CreditCard,
  Download,
  KeyRound,
  ListChecks,
  PiggyBank,
  Scale,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
  Users,
  Wallet,
} from "@flump/icons/web";
import type { IconComponent } from "@flump/icons/web";
import { ICON_TILE_DOMAIN_TONE } from "@repo/ui";
import type { IconTileTone } from "@repo/ui";
import { LEARN_GUIDES } from "@repo/ui/learn";
import { LEARN_ICONS } from "@repo/ui/learn/icons";
import { TOOL_CATALOGUE } from "@repo/ui/tools";
import { TOOL_ICONS } from "@repo/ui/tools/icons";
import { opensInExample } from "~/features/example/examplePaths";
import { SECURITY_PATH } from "~/features/settings/securityPath";
import { settingsTabItems } from "~/features/settings/settings-tabs";
import type { SettingsTab } from "~/features/settings/settings-tabs";
import { isFeatureOn } from "~/utils/rollout";
import type { RolloutFeatures } from "~/utils/rollout";
import { tileTone } from "../AllFeatures/areaLook";
import { featureGroups } from "../AllFeatures/featureGroups";
import { PROFILE_ROUTE, SETTINGS_ROUTE } from "../navConfig";

export interface SearchItem {
  readonly key: string;
  readonly title: string;
  readonly under: string;
  readonly icon: IconComponent;
  readonly tone: IconTileTone;
  readonly path: string;
  readonly words?: string;
  readonly line?: string;
  readonly weight?: number;
  readonly article?: HelpArticle;
}

export interface SearchFacts {
  readonly enabledPages: Array<string>;
  readonly features: RolloutFeatures;
  readonly country?: string | null;
  readonly business: boolean;
  readonly hasBusiness: boolean;
  readonly isExample: boolean;
}

const PHONE_KEY: Readonly<Record<string, string>> = {
  taxAndPay: "takeHome",
  mortgageEstimates: "mortgage-estimates",
  borrowing: "mortgage-estimates",
};

type Label = (key: string) => string;

const whatOpensHere = (
  { isExample }: SearchFacts,
  items: ReadonlyArray<SearchItem>,
): ReadonlyArray<SearchItem> =>
  isExample ? items.filter(({ path }) => opensInExample(path.replace(/\?.*$/, ""))) : items;

const CALCULATOR_WEIGHT = 0.4;

const TOPIC_ICONS = {
  "list-checks": ListChecks,
  scale: Scale,
  wallet: Wallet,
  banknote: Banknote,
  "clipboard-list": ClipboardList,
  "piggy-bank": PiggyBank,
  "credit-card": CreditCard,
  bot: Bot,
  "shield-check": ShieldCheck,
} as const satisfies Record<(typeof TOPIC_LOOK)[keyof typeof TOPIC_LOOK]["icon"], IconComponent>;

const TAB_LOOK: Record<SettingsTab, { readonly icon: IconComponent; readonly words: string }> = {
  general: { icon: Settings, words: "preferences" },
  "what-you-use": { icon: SlidersHorizontal, words: "whatYouUse" },
  plan: { icon: CreditCard, words: "plan" },
  "connect-ai": { icon: Bot, words: "connectAi" },
  data: { icon: Download, words: "data" },
  household: { icon: Users, words: "household" },
};

const isAreaOpen = ({ features, country }: SearchFacts, feature: FeatureKey): boolean =>
  isFeatureOn(features, feature) && featureAllowedInCountry(feature, country);

function settingsItems(facts: SearchFacts, label: Label): Array<SearchItem> {
  const settings = label("settings");
  const profile = label("profile");
  const tabs = settingsTabItems({
    householdAvailable: isAreaOpen(facts, "household"),
    planAvailable: isAreaOpen(facts, "plus"),
  }).filter(({ value }) => value !== "connect-ai" || isAreaOpen(facts, "connectAi"));
  return [
    {
      key: "profile",
      title: profile,
      under: profile,
      icon: UserRound,
      tone: "teal",
      path: PROFILE_ROUTE,
      words: PAGE_WORDS.profile,
    },
    {
      key: "security",
      title: "Security",
      under: profile,
      icon: KeyRound,
      tone: "teal",
      path: SECURITY_PATH,
      words: PAGE_WORDS.security,
    },
    ...tabs.map(({ value, label: title }): SearchItem => {
      const isFirst = value === "general";
      return {
        key: value,
        title: isFirst ? settings : title,
        under: settings,
        icon: TAB_LOOK[value].icon,
        tone: "teal",
        path: `${SETTINGS_ROUTE}?tab=${value}`,
        words: [PAGE_WORDS[TAB_LOOK[value].words], isFirst ? PAGE_WORDS.settings : ""].join(" "),
      };
    }),
  ];
}

const calculatorItems = (facts: SearchFacts, label: Label): Array<SearchItem> =>
  isAreaOpen(facts, "calculators")
    ? TOOL_CATALOGUE.map(({ slug, title, description, icon }) => ({
        key: slug,
        title,
        under: label("calculators"),
        icon: TOOL_ICONS[icon],
        tone: "teal",
        path: `/tools/${slug}`,
        line: description,
        weight: CALCULATOR_WEIGHT,
      }))
    : [];

export const placeItems = (facts: SearchFacts, label: Label): ReadonlyArray<SearchItem> =>
  whatOpensHere(facts, [
    ...featureGroups(facts.enabledPages, facts).flatMap((group) =>
      group.pages.flatMap((page): Array<SearchItem> =>
        page.route && page.icon && !page.comingSoon
          ? [
              {
                key: page.key,
                title: label(page.label ?? page.key),
                under: label(group.key),
                icon: page.icon,
                tone: tileTone(page),
                path: page.route,
                words: PAGE_WORDS[PHONE_KEY[page.key] ?? page.key],
              },
            ]
          : [],
      ),
    ),
    ...settingsItems(facts, label),
    ...calculatorItems(facts, label),
  ]);

const topicTitle = (article: HelpArticle): string =>
  HELP_TOPICS.find(({ key }) => key === article.topic)?.title ?? "";

export const articleItems = (facts: SearchFacts): ReadonlyArray<SearchItem> =>
  whatOpensHere(
    facts,
    openHelpArticles((feature) => isAreaOpen(facts, feature)).flatMap((article) =>
      article.web
        ? [
            {
              key: article.id,
              title: article.title,
              under: topicTitle(article),
              icon: TOPIC_ICONS[TOPIC_LOOK[article.topic].icon],
              tone: TOPIC_LOOK[article.topic].tone,
              path: article.web.open.path,
              article,
            },
          ]
        : [],
    ),
  );

export const guideItems = ({ country }: SearchFacts, label: Label): ReadonlyArray<SearchItem> =>
  usesUkRules(country)
    ? LEARN_GUIDES.map(({ slug, title, description, icon, domain }) => ({
        key: slug,
        title,
        under: label("moneyGuides"),
        icon: LEARN_ICONS[icon],
        tone: ICON_TILE_DOMAIN_TONE[domain],
        path: `/learn/${slug}`,
        line: description,
      }))
    : [];
