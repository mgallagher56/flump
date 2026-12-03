import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildFinancialPicture, SAMPLE_HOUSEHOLDS } from "../../packages/finance-engine/src/index";
import { NAV_BREAKPOINT, NAV_WIDE_BREAKPOINT } from "../../packages/tokens/src/breakpoints";
import { elevationShadows } from "../../packages/tokens/src/elevation";
import {
  colors as primitiveColors,
  fontSizes as primitiveFontSizes,
  radii as primitiveRadii,
  shadows as primitiveShadows,
  spacing as primitiveSpacing,
  semanticTokens,
} from "../../packages/tokens/src/index";
import {
  densityRadii,
  densitySizes,
  densitySpacing,
  pageSpacing,
  sizes as primitiveSizes,
  zIndex as primitiveZIndex,
} from "../../packages/tokens/src/layout";
import {
  marketingDurations,
  marketingEasings,
  durations as primitiveDurations,
  easings as primitiveEasings,
} from "../../packages/tokens/src/motion";
import {
  breakpoints,
  dark,
  durations,
  easings,
  fontSizes,
  light,
  textStyles as nativeTextStyles,
  radii,
  sizes,
  spacing,
  zIndex,
} from "../../packages/tokens/src/native.generated";
import type { ColorKey, ShadowKey } from "../../packages/tokens/src/native.generated";
import {
  fontFamilies,
  fonts,
  fontWeights,
  letterSpacings,
  lineHeights,
  textStyles as webTextStyles,
} from "../../packages/tokens/src/typography";
import {
  floorLayout,
  LOGO_FLOOR,
  LOGO_OPACITY,
  LOGO_ORBS,
  LOGO_VIEWBOX,
  orbLayout,
} from "../../packages/ui/src/primitives/FlumpLogo/FlumpLogo.art";
import {
  DOCUMENT_GRID_WIDTH,
  DOCUMENT_MIN_TEXT,
  DOCUMENT_MIN_WIDTH,
  documentDefinitions,
  documentEffects,
  documentRoleTokens,
  EXAMPLE_TAG,
  tornEdgePath,
} from "../../packages/ui/src/primitives/Illustration/Illustration.documents";
import { sceneDefinitions } from "../../packages/ui/src/primitives/Illustration/Illustration.scenes";

export const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url)).replace(/\/$/, "");

function resolveFontPath(pkg: string, file: string): string {
  const candidates = [
    resolve(REPO_ROOT, "packages/ui/node_modules", pkg, "files", file),
    resolve(REPO_ROOT, "node_modules", pkg, "files", file),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error(`Missing font file ${file} in ${pkg}`);
}

function readFontBase64(pkg: string, file: string): string {
  return readFileSync(resolveFontPath(pkg, file)).toString("base64");
}

/** The app look's tile and orb images (W1), embedded as base64 so the book stays one file. */
const APP_ORB_TONES = ["sky", "teal", "violet", "rose"] as const;
export type AppOrbTone = (typeof APP_ORB_TONES)[number];
type ThemePair = { light: string; dark: string };

function readUiAssetBase64(relative: string): string {
  return readFileSync(resolve(REPO_ROOT, "packages/ui/src/assets", relative)).toString("base64");
}

const pair = (name: (theme: "light" | "dark") => string): ThemePair => ({
  light: readUiAssetBase64(name("light")),
  dark: readUiAssetBase64(name("dark")),
});

function loadAppLookAssets(): BrandTokens["appLookAssets"] {
  return {
    grain: {
      standard: pair((t) => `grain/grain-standard-${t}.webp`),
      figure: pair((t) => `grain/grain-figure-${t}.webp`),
    },
    orbs: {
      sky: pair((t) => `orbs/sky-${t}.webp`),
      teal: pair((t) => `orbs/teal-${t}.webp`),
      violet: pair((t) => `orbs/violet-${t}.webp`),
      rose: pair((t) => `orbs/rose-${t}.webp`),
    } satisfies Record<AppOrbTone, ThemePair>,
  };
}

export interface BrandTokens {
  native: {
    light: typeof light;
    dark: typeof dark;
    spacing: typeof spacing;
    radii: typeof radii;
    sizes: typeof sizes;
    fontSizes: typeof fontSizes;
    textStyles: typeof nativeTextStyles;
    durations: typeof durations;
    easings: typeof easings;
    zIndex: typeof zIndex;
    breakpoints: typeof breakpoints;
  };
  authored: {
    primitiveColors: typeof primitiveColors;
    primitiveFontSizes: typeof primitiveFontSizes;
    primitiveRadii: typeof primitiveRadii;
    primitiveShadows: typeof primitiveShadows;
    primitiveSpacing: typeof primitiveSpacing;
    semanticTokens: typeof semanticTokens;
    elevationShadows: typeof elevationShadows;
    pageSpacing: typeof pageSpacing;
    densitySpacing: typeof densitySpacing;
    densitySizes: typeof densitySizes;
    densityRadii: typeof densityRadii;
    primitiveSizes: typeof primitiveSizes;
    primitiveZIndex: typeof primitiveZIndex;
    primitiveDurations: typeof primitiveDurations;
    primitiveEasings: typeof primitiveEasings;
    marketingDurations: typeof marketingDurations;
    marketingEasings: typeof marketingEasings;
    fontFamilies: typeof fontFamilies;
    fonts: typeof fonts;
    fontWeights: typeof fontWeights;
    lineHeights: typeof lineHeights;
    letterSpacings: typeof letterSpacings;
    webTextStyles: typeof webTextStyles;
    navBreakpoint: typeof NAV_BREAKPOINT;
    navWideBreakpoint: typeof NAV_WIDE_BREAKPOINT;
  };
  logo: {
    viewBox: typeof LOGO_VIEWBOX;
    orbs: typeof LOGO_ORBS;
    floor: typeof LOGO_FLOOR;
    opacity: typeof LOGO_OPACITY;
    orbLayout: typeof orbLayout;
    floorLayout: typeof floorLayout;
    faviconSvg: string;
  };
  illustration: {
    gridWidth: typeof DOCUMENT_GRID_WIDTH;
    minWidth: typeof DOCUMENT_MIN_WIDTH;
    minText: typeof DOCUMENT_MIN_TEXT;
    exampleTag: typeof EXAMPLE_TAG;
    definitions: typeof documentDefinitions;
    scenes: typeof sceneDefinitions;
    roleTokens: typeof documentRoleTokens;
    effects: typeof documentEffects;
    tornEdgePath: typeof tornEdgePath;
  };
  fontsBase64: {
    headingLatinWoff2: string;
    bodyLatinWoff2: string;
  };
  appLookAssets: {
    grain: { standard: ThemePair; figure: ThemePair };
    orbs: Record<AppOrbTone, ThemePair>;
  };
  sampleHousehold: {
    netWorth: string;
    leftOver: string;
    savings: string;
    savingsNumeric: number;
    savingsRate: string;
    pension: string;
    salary: string;
    netMonthly: string;
    comesIn: string;
    goesOut: string;
    mortgage: string;
    mortgageRate: string;
    fixedUntil: string;
    card: string;
    cardRate: string;
    home: string;
    loan: string;
  };
}

function loadSampleHousehold(): BrandTokens["sampleHousehold"] {
  const fixture = SAMPLE_HOUSEHOLDS.homeowner.fixture;
  const picture = buildFinancialPicture(fixture);
  const account = (type: string) => fixture.accounts.find((a) => a.type === type);
  const gbp = new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    maximumFractionDigits: 0,
  });
  const pctFmt = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });
  const monthYearFmt = new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const savingsAcc = account("Saving");
  const pensionAcc = account("Pension");
  const mortgageAcc = account("Mortgage");
  const cardAcc = account("Credit Card");
  const homeAcc = account("Property");
  const loanAcc = account("Loan");
  const comesIn = fixture.budget
    .filter((entry) => entry.isIncome)
    .reduce((sum, entry) => sum + entry.amount, 0);
  const goesOut = fixture.budget
    .filter((entry) => !entry.isIncome)
    .reduce((sum, entry) => sum + entry.amount, 0);
  const salaryNum = Number(fixture.profile.annualSalary ?? 0);
  const savingsNum = Number(savingsAcc?.balance ?? 0);
  const fixedDate = mortgageAcc?.fixedRateEndDate ?? "2028-09-30";
  const [yr = 2028, mo = 9] = fixedDate.split("-").map(Number);

  return {
    netWorth: gbp.format(picture.netWorth.netWorth),
    leftOver:
      picture.budget.status === "known"
        ? gbp.format(picture.budget.value.surplus)
        : gbp.format(comesIn - goesOut),
    savings: gbp.format(savingsNum),
    savingsNumeric: savingsNum,
    savingsRate: `${pctFmt.format(Number(savingsAcc?.interestRate ?? 0))}% AER`,
    pension: gbp.format(Number(pensionAcc?.balance ?? 0)),
    salary: gbp.format(salaryNum),
    netMonthly: gbp.format(comesIn),
    comesIn: gbp.format(comesIn),
    goesOut: gbp.format(goesOut),
    mortgage: gbp.format(Number(mortgageAcc?.balance ?? 0)),
    mortgageRate: `${pctFmt.format(Number(mortgageAcc?.interestRate ?? 0))}%`,
    fixedUntil: monthYearFmt.format(new Date(Date.UTC(yr, mo - 1, 15))),
    card: gbp.format(Number(cardAcc?.balance ?? 0)),
    cardRate: `${pctFmt.format(Number(cardAcc?.interestRate ?? 0))}% APR`,
    home: gbp.format(Number(homeAcc?.balance ?? 0)),
    loan: gbp.format(Number(loanAcc?.balance ?? 0)),
  };
}

export function loadBrandTokens(): BrandTokens {
  const faviconSvg = readFileSync(resolve(REPO_ROOT, "apps/web/public/favicon.svg"), "utf8");
  return {
    native: {
      light,
      dark,
      spacing,
      radii,
      sizes,
      fontSizes,
      textStyles: nativeTextStyles,
      durations,
      easings,
      zIndex,
      breakpoints,
    },
    authored: {
      primitiveColors,
      primitiveFontSizes,
      primitiveRadii,
      primitiveShadows,
      primitiveSpacing,
      semanticTokens,
      elevationShadows,
      pageSpacing,
      densitySpacing,
      densitySizes,
      densityRadii,
      primitiveSizes,
      primitiveZIndex,
      primitiveDurations,
      primitiveEasings,
      marketingDurations,
      marketingEasings,
      fontFamilies,
      fonts,
      fontWeights,
      lineHeights,
      letterSpacings,
      webTextStyles,
      navBreakpoint: NAV_BREAKPOINT,
      navWideBreakpoint: NAV_WIDE_BREAKPOINT,
    },
    logo: {
      viewBox: LOGO_VIEWBOX,
      orbs: LOGO_ORBS,
      floor: LOGO_FLOOR,
      opacity: LOGO_OPACITY,
      orbLayout,
      floorLayout,
      faviconSvg,
    },
    illustration: {
      gridWidth: DOCUMENT_GRID_WIDTH,
      minWidth: DOCUMENT_MIN_WIDTH,
      minText: DOCUMENT_MIN_TEXT,
      exampleTag: EXAMPLE_TAG,
      definitions: documentDefinitions,
      scenes: sceneDefinitions,
      roleTokens: documentRoleTokens,
      effects: documentEffects,
      tornEdgePath,
    },
    fontsBase64: {
      headingLatinWoff2: readFontBase64(
        "@fontsource-variable/plus-jakarta-sans",
        "plus-jakarta-sans-latin-wght-normal.woff2",
      ),
      bodyLatinWoff2: readFontBase64("@fontsource-variable/inter", "inter-latin-wght-normal.woff2"),
    },
    appLookAssets: loadAppLookAssets(),
    sampleHousehold: loadSampleHousehold(),
  };
}

export function toCssIdent(path: string): string {
  return path
    .replaceAll(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replaceAll(/[^a-zA-Z0-9]+/g, "-")
    .replaceAll(/^-|-$/g, "")
    .toLowerCase();
}

export function colorVar(key: ColorKey): string {
  return `var(--color-${toCssIdent(key)})`;
}

export function shadowVar(key: ShadowKey): string {
  return `var(--shadow-${toCssIdent(key)})`;
}

export function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
