import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { trackedFiles } from "./scan";

export const PHONE_PICTURES_RECORD = "scripts/phone-pictures.json";
export const RETAKE_GUIDE =
  'apps/mobile/e2e/README.md, "Take the website\'s phone pictures": bun run test:e2e:android both site';

const PHONE_PICTURES = ["home", "budget", "check-in"] as const;
type PhonePicture = (typeof PHONE_PICTURES)[number];
export type Fingerprints = Record<PhonePicture, string>;

const component = (name: string) => `apps/mobile/src/components/${name}`;

const EVERY_PICTURE = [
  ...[
    "Button",
    "Card",
    "GrainLayer",
    "Icon",
    "Money",
    "OrbBand",
    "OrbCluster",
    "OrbGroup",
    "PageTitle",
    "PageWash",
    "Screen",
    "Text",
  ].map(component),
  "apps/mobile/assets/grain",
  "apps/mobile/assets/orbs",
  "packages/ui/src/assets/orbs",
  "packages/tokens/src/native.generated.ts",
  "packages/finance-engine/src/sample-households/homeowner.ts",
];
const TAB_PAGE = [
  "AppHeader",
  "HeroFigure",
  "InfoTip",
  "QuickActionsButton",
  "TabBar",
  "TokenGradient",
].map(component);

const IN_VIEW_FILES: Record<PhonePicture, ReadonlyArray<string>> = {
  home: [
    ...EVERY_PICTURE,
    ...TAB_PAGE,
    ...[
      "HomeCard",
      "HomeExtraCard",
      "HomeGrid",
      "HomeLineGraph",
      "IconTile",
      "NetWorthTrendBars",
      "StatusBadge",
    ].map(component),
    "apps/mobile/src/screens/Home",
  ],
  budget: [
    ...EVERY_PICTURE,
    ...TAB_PAGE,
    ...["BudgetCategoryList", "BudgetRing", "IconTile", "KpiStrip"].map(component),
    "apps/mobile/src/screens/Budget/Budget.tsx",
  ],
  "check-in": [
    ...EVERY_PICTURE,
    ...["CurrencyInput", "FillBar", "FormField"].map(component),
    "apps/mobile/src/screens/CheckIn",
  ],
};

const NOT_DRAWN = /\.(?:test|states)\.tsx?$/;

export function phonePictureFingerprints(root: string): Fingerprints {
  const tracked = trackedFiles(root, [...new Set(Object.values(IN_VIEW_FILES).flat())]);
  const print = (picture: PhonePicture) => {
    const hash = createHash("sha256");
    for (const path of IN_VIEW_FILES[picture]) {
      const files = tracked.filter(
        (file) => (file === path || file.startsWith(`${path}/`)) && !NOT_DRAWN.test(file),
      );
      if (files.length === 0) {
        throw new Error(`${path} is gone: correct IN_VIEW_FILES in scripts/lib/phone-pictures.ts`);
      }
      for (const file of files) {
        hash
          .update(`${file}\0`)
          .update(readFileSync(join(root, file)))
          .update("\0");
      }
    }
    return hash.digest("hex").slice(0, 16);
  };
  return { home: print("home"), budget: print("budget"), "check-in": print("check-in") };
}

export const stalePhonePictures = (taken: Partial<Fingerprints>, now: Fingerprints) =>
  PHONE_PICTURES.filter((picture) => taken[picture] !== now[picture]);
