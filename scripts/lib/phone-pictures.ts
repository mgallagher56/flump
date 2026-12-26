import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { trackedFiles } from "./scan";

/** Where the pictures' fingerprints are kept, written as the pictures are (apps/marketing/scripts/phone-pictures.ts). */
export const PHONE_PICTURES_RECORD = "scripts/phone-pictures.json";
export const RETAKE_GUIDE =
  'apps/mobile/e2e/README.md, "Take the website\'s phone pictures": bun run test:e2e:android both site';

const PHONE_PICTURES = ["home", "budget", "check-in"] as const;
type PhonePicture = (typeof PHONE_PICTURES)[number];
export type Fingerprints = Record<PhonePicture, string>;

const component = (name: string) => `apps/mobile/src/components/${name}`;

/** What every one of the pictures shows: the frame of a page, its surfaces, words and figures. */
const EVERY_PICTURE = [
  ...[
    "Button",
    "Card",
    "Icon",
    "Money",
    "OrbCluster",
    "PageTitle",
    "PageWash",
    "Screen",
    "Text",
  ].map(component),
  "apps/mobile/assets/orbs",
  "packages/tokens/src/native.generated.ts",
  "packages/finance-engine/src/sample-households/homeowner.ts",
];
const TAB_PAGE = ["AppHeader", "HeroFigure", "InfoTip", "QuickActionsButton", "TabBar"].map(
  component,
);

/**
 * The files that draw what is in view in each picture, and not all that a screen can show: a form
 * nobody sees there would warn for nothing. A part new to a screen changes the screen's own file.
 */
const DRAWN_BY: Record<PhonePicture, ReadonlyArray<string>> = {
  home: [
    ...EVERY_PICTURE,
    ...TAB_PAGE,
    ...["HomeCard", "HomeExtraCard", "HomeGrid", "NetWorthTrendBars"].map(component),
    "apps/mobile/src/screens/Home",
  ],
  budget: [
    ...EVERY_PICTURE,
    ...TAB_PAGE,
    ...["BudgetCategoryList", "BudgetRing", "KpiStrip"].map(component),
    "apps/mobile/src/screens/Budget/Budget.tsx",
  ],
  "check-in": [
    ...EVERY_PICTURE,
    ...["CurrencyInput", "FillBar", "FormField"].map(component),
    "apps/mobile/src/screens/CheckIn",
  ],
};

const NOT_DRAWN = /\.(?:test|states)\.tsx?$/;

/** One short hash per picture of the files that draw it, as they are in the working tree. */
export function phonePictureFingerprints(root: string): Fingerprints {
  const tracked = trackedFiles(root, [...new Set(Object.values(DRAWN_BY).flat())]);
  const print = (picture: PhonePicture) => {
    const hash = createHash("sha256");
    for (const path of DRAWN_BY[picture]) {
      const files = tracked.filter(
        (file) => (file === path || file.startsWith(`${path}/`)) && !NOT_DRAWN.test(file),
      );
      if (files.length === 0) {
        throw new Error(`${path} is gone: correct DRAWN_BY in scripts/lib/phone-pictures.ts`);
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

/** The pictures whose screen has changed since they were taken. */
export const stalePhonePictures = (taken: Partial<Fingerprints>, now: Fingerprints) =>
  PHONE_PICTURES.filter((picture) => taken[picture] !== now[picture]);
