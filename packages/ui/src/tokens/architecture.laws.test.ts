// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vite-plus/test";

const UI_SRC = path.resolve(__dirname, "..");
const FOUNDATIONS_DIR = path.join(UI_SRC, "foundations");
const PRIMITIVES_DIR = path.join(UI_SRC, "primitives");
const PATTERNS_DIR = path.join(UI_SRC, "patterns");
const CALCULATORS_DIR = path.join(UI_SRC, "calculators");
const DEBT_FEATURES_DIR = path.resolve(
  __dirname,
  "../../../../apps/web/app/features/debt/components",
);
const SETTINGS_FEATURES_DIR = path.resolve(
  __dirname,
  "../../../../apps/web/app/features/settings/components",
);
const AI_CONNECTIONS_FEATURES_DIR = path.resolve(
  __dirname,
  "../../../../apps/web/app/features/ai-connections/components",
);
const FEEDBACK_FEATURES_DIR = path.resolve(
  __dirname,
  "../../../../apps/web/app/features/feedback/components",
);
const SEND_FEEDBACK_FEATURES_DIR = path.resolve(
  __dirname,
  "../../../../apps/web/app/features/send-feedback/components",
);
const MORTGAGE_FEATURES_DIR = path.resolve(
  __dirname,
  "../../../../apps/web/app/features/mortgage/components",
);
const DASHBOARD_FEATURES_DIR = path.resolve(
  __dirname,
  "../../../../apps/web/app/features/dashboard/components",
);
const CHARTS_FEATURES_DIR = path.resolve(
  __dirname,
  "../../../../apps/web/app/features/charts/components",
);
const SNAPSHOT_FEATURES_DIR = path.resolve(
  __dirname,
  "../../../../apps/web/app/features/snapshot/components",
);
const YOUR_YEAR_FEATURES_DIR = path.resolve(
  __dirname,
  "../../../../apps/web/app/features/your-year/components",
);
const INTRO_FEATURES_DIR = path.resolve(
  __dirname,
  "../../../../apps/web/app/features/intro/components",
);
const ASK_FEATURES_DIR = path.resolve(
  __dirname,
  "../../../../apps/web/app/features/ask/components",
);
const TEMPLATES_DIR = path.join(UI_SRC, "templates");
const MARKETING_COMPONENTS_DIR = path.resolve(
  __dirname,
  "../../../../apps/marketing/src/components",
);
const MARKETING_PAGES_DIR = path.resolve(__dirname, "../../../../apps/marketing/src/pages");

function getSubdirectories(dir: string): Array<string> {
  if (!fs.existsSync(dir)) {
    return [];
  }
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
}

function verifyColocatedStructure(baseDir: string, componentName: string) {
  const dir = path.join(baseDir, componentName);
  const files = fs.readdirSync(dir);

  expect(files, `Component ${componentName} must contain ${componentName}.tsx`).toContain(
    `${componentName}.tsx`,
  );

  expect(files, `Component ${componentName} must contain ${componentName}.styles.ts`).toContain(
    `${componentName}.styles.ts`,
  );

  expect(files, `Component ${componentName} must contain ${componentName}.stories.tsx`).toContain(
    `${componentName}.stories.tsx`,
  );

  expect(files, `Component ${componentName} must contain ${componentName}.test.tsx`).toContain(
    `${componentName}.test.tsx`,
  );

  // No barrels (owner, 9 December 2026): importers name the file that defines each export.
  expect(files, `Component ${componentName} must not contain an index.ts barrel`).not.toContain(
    "index.ts",
  );
  expect(files, `Component ${componentName} must not contain an index.tsx barrel`).not.toContain(
    "index.tsx",
  );
}

const scanStatusText = (pattern: RegExp) => {
  const repoRoot = path.resolve(__dirname, "../../../..");
  const roots = ["packages/ui/src", "apps/web/app", "apps/marketing/src"].map((r) =>
    path.join(repoRoot, r),
  );
  const offenders: Array<string> = [];
  let scanned = 0;
  const walk = (dir: string) => {
    if (!fs.existsSync(dir)) {
      return;
    }
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name === "styled-system") {
        continue;
      }
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.(test|stories)\.tsx?$/.test(entry.name)) {
        scanned++;
        if (pattern.test(fs.readFileSync(full, "utf8"))) {
          offenders.push(path.relative(repoRoot, full));
        }
      }
    }
  };
  for (const root of roots) {
    walk(root);
  }
  expect(scanned).toBeGreaterThan(100);
  return offenders;
};

describe("Architecture & Design System Laws", () => {
  describe("1. Colocated Component Directory Law", () => {
    it("enforces colocated structure for all foundations", () => {
      const foundations = getSubdirectories(FOUNDATIONS_DIR);
      expect(foundations.length).toBeGreaterThanOrEqual(5);
      // E15 registered foundations (new directories must be listed here deliberately).
      for (const expected of [
        "ColorPalette",
        "DataVizPalette",
        "DirectionCSignoff",
        "Elevation",
        "Motion",
        "PageRules", // E16 PR 2
        "SpacingAndRadii",
        "TypographyScale",
      ]) {
        expect(foundations).toContain(expected);
      }
      for (const comp of foundations) {
        verifyColocatedStructure(FOUNDATIONS_DIR, comp);
      }
    });

    it("keeps hooks/, charts/ and testing/ as component-free utility directories", () => {
      // These hold plain TS (hooks, framework-free helpers), so the colocated component law does not
      // apply. They must not grow components: any non-test .tsx or .styles.ts belongs in a
      // registered component directory instead.
      for (const dir of ["hooks", "charts", "testing"]) {
        const files = fs.readdirSync(path.join(UI_SRC, dir));
        expect(files.length).toBeGreaterThan(0);
        const offenders = files.filter(
          (f) => (f.endsWith(".tsx") && !f.endsWith(".test.tsx")) || f.endsWith(".styles.ts"),
        );
        expect(offenders, `${dir}/ must not contain components`).toEqual([]);
      }
    });

    it("enforces colocated structure for all primitives", () => {
      const primitives = getSubdirectories(PRIMITIVES_DIR);
      expect(primitives).toContain("Icon");
      expect(primitives.length).toBeGreaterThanOrEqual(9);
      for (const comp of primitives) {
        verifyColocatedStructure(PRIMITIVES_DIR, comp);
      }
    });

    it("registers the E15 phase 2 primitives and patterns (deliberately listed)", () => {
      const primitives = getSubdirectories(PRIMITIVES_DIR);
      for (const expected of [
        "Checkbox",
        "CurrencyInput",
        "DataList",
        "DocumentIllustration", // W3: split from Illustration so document-only pages skip the flat scenes
        "FlumpLogo",
        "FormActions",
        "FormField",
        "Heading",
        "IconTile",
        "Illustration",
        "InfoTip",
        "InlineAlert",
        "Menu",
        "Money",
        "PercentInput",
        "WholeNumberInput",
        "Popover",
        "RadioCardGroup",
        "SavedFigure",
        "Select",
        "Switch",
        "Tabs",
        "Text",
        "Sheet",
        "Skeleton",
        "Stepper",
        "Text",
        "TextInput",
        "Toast",
        "Tooltip",
      ]) {
        expect(primitives).toContain(expected);
      }
      const patterns = getSubdirectories(PATTERNS_DIR);
      for (const expected of [
        "BreathingRoomPreview",
        "ChartFigure",
        "ChartLegend",
        "ChartTooltipContent",
        "CheckInPreview",
        "CoachCard",
        "ConfirmDialog",
        "DashboardPreview",
        "DebtBorrowingPreview",
        "DebtHelpLink",
        "EmptyState",
        "HeroFigure",
        "KpiStrip",
        "MoneyHelperGuidance",
        "PreviewFrame",
        "SavingsPensionPreview",
        "ScenarioZone",
      ]) {
        expect(patterns).toContain(expected);
      }
    });

    it("enforces colocated structure for all layout patterns", () => {
      const patterns = getSubdirectories(PATTERNS_DIR);
      expect(patterns.length).toBeGreaterThanOrEqual(9);
      for (const comp of patterns) {
        verifyColocatedStructure(PATTERNS_DIR, comp);
      }
    });

    it("enforces colocated structure for features/debt components", () => {
      if (fs.existsSync(DEBT_FEATURES_DIR)) {
        const debtComponents = getSubdirectories(DEBT_FEATURES_DIR);
        expect(debtComponents.length).toBeGreaterThanOrEqual(1);
        for (const comp of debtComponents) {
          verifyColocatedStructure(DEBT_FEATURES_DIR, comp);
        }
      }
    });

    it("enforces colocated structure for features/settings components (E15 T3.10)", () => {
      const settingsComponents = getSubdirectories(SETTINGS_FEATURES_DIR);
      expect(settingsComponents.length).toBeGreaterThanOrEqual(1);
      for (const comp of settingsComponents) {
        verifyColocatedStructure(SETTINGS_FEATURES_DIR, comp);
      }
    });

    it("enforces colocated structure for features/mortgage components (E15 pilot)", () => {
      const mortgageComponents = getSubdirectories(MORTGAGE_FEATURES_DIR);
      for (const expected of [
        "BtlOverview",
        "HousingRoomSummary",
        "IncomeMultipleTool",
        "LoanFromPaymentTool",
        "LtvMilestones",
        "MortgageAlerts",
        "MortgageSummary",
        "MortgageTracker",
        "OverpayVsSaveCompare",
        "OverpaymentSimulator",
        "RateChangeTool",
        "StampDutyEstimate",
      ]) {
        expect(mortgageComponents).toContain(expected);
      }
      for (const comp of mortgageComponents) {
        verifyColocatedStructure(MORTGAGE_FEATURES_DIR, comp);
      }
    });

    it("enforces colocated structure for every features/dashboard component (E15)", () => {
      const dashboardComponents = getSubdirectories(DASHBOARD_FEATURES_DIR);
      expect(dashboardComponents).toContain("HomeDashboard");
      for (const comp of dashboardComponents) {
        verifyColocatedStructure(DASHBOARD_FEATURES_DIR, comp);
      }
    });

    it("enforces colocated structure for every features/charts component (E15 chart kit)", () => {
      const chartComponents = getSubdirectories(CHARTS_FEATURES_DIR);
      expect(chartComponents).toContain("ChartTooltip");
      for (const comp of chartComponents) {
        verifyColocatedStructure(CHARTS_FEATURES_DIR, comp);
      }
    });

    it("enforces colocated structure for every features/snapshot component (E30)", () => {
      const snapshotComponents = getSubdirectories(SNAPSHOT_FEATURES_DIR);
      expect(snapshotComponents).toContain("CheckInSheet");
      for (const comp of snapshotComponents) {
        verifyColocatedStructure(SNAPSHOT_FEATURES_DIR, comp);
      }
    });

    it("enforces colocated structure for every features/your-year component (F5)", () => {
      const yearComponents = getSubdirectories(YOUR_YEAR_FEATURES_DIR);
      expect(yearComponents).toContain("YearPartsSheet");
      for (const comp of yearComponents) {
        verifyColocatedStructure(YOUR_YEAR_FEATURES_DIR, comp);
      }
    });

    it("enforces colocated structure for page templates (E15 T2.13)", () => {
      const templates = getSubdirectories(TEMPLATES_DIR);
      expect(templates).toContain("PageTemplates");
      for (const comp of templates) {
        verifyColocatedStructure(TEMPLATES_DIR, comp);
      }
    });

    it("allows var(--colors-*) only in src/charts (chartColor, chartInk) for the chart kit and templates", () => {
      const chartsDir = path.join(UI_SRC, "charts");
      const allowed = fs
        .readdirSync(chartsDir)
        .filter((f) => /\.tsx?$/.test(f) && !f.includes(".test."))
        .filter((f) => fs.readFileSync(path.join(chartsDir, f), "utf8").includes("var(--colors-"));
      expect(allowed.sort()).toEqual(["chartColor.ts", "chartInk.ts"]);

      const kitDirs = [
        path.join(PATTERNS_DIR, "ChartFigure"),
        path.join(PATTERNS_DIR, "ChartLegend"),
        path.join(PATTERNS_DIR, "ChartTooltipContent"),
        path.join(UI_SRC, "templates", "PageTemplates"),
        path.join(CHARTS_FEATURES_DIR, "ChartTooltip"),
      ];
      for (const dir of kitDirs) {
        for (const file of fs.readdirSync(dir)) {
          if (!/\.tsx?$/.test(file) || file.includes(".test.")) {
            continue;
          }
          expect(
            fs.readFileSync(path.join(dir, file), "utf8").includes("var(--colors-"),
            `${file} must use chartColor or CHART_INK instead of var(--colors-*)`,
          ).toBe(false);
        }
      }
    });

    it("enforces colocated structure for all calculators", () => {
      const calculators = getSubdirectories(CALCULATORS_DIR);
      expect(calculators.length).toBeGreaterThanOrEqual(7);
      for (const comp of calculators) {
        verifyColocatedStructure(CALCULATORS_DIR, comp);
      }
    });

    it("enforces colocated structure for features/ai-connections components", () => {
      if (fs.existsSync(AI_CONNECTIONS_FEATURES_DIR)) {
        const aiComponents = getSubdirectories(AI_CONNECTIONS_FEATURES_DIR);
        expect(aiComponents.length).toBeGreaterThanOrEqual(1);
        for (const comp of aiComponents) {
          verifyColocatedStructure(AI_CONNECTIONS_FEATURES_DIR, comp);
        }
      }
    });

    it("enforces colocated structure for features/feedback components", () => {
      if (fs.existsSync(FEEDBACK_FEATURES_DIR)) {
        const feedbackComponents = getSubdirectories(FEEDBACK_FEATURES_DIR);
        expect(feedbackComponents.length).toBeGreaterThanOrEqual(1);
        for (const comp of feedbackComponents) {
          verifyColocatedStructure(FEEDBACK_FEATURES_DIR, comp);
        }
      }
    });

    it("enforces colocated structure for features/intro components (intro for new users)", () => {
      const introComponents = getSubdirectories(INTRO_FEATURES_DIR);
      expect(introComponents.length).toBeGreaterThanOrEqual(6);
      for (const comp of introComponents) {
        verifyColocatedStructure(INTRO_FEATURES_DIR, comp);
      }
    });

    it("enforces colocated structure for features/ask components (in-app AI questions)", () => {
      const askComponents = getSubdirectories(ASK_FEATURES_DIR);
      expect(askComponents.length).toBeGreaterThanOrEqual(2);
      for (const comp of askComponents) {
        verifyColocatedStructure(ASK_FEATURES_DIR, comp);
      }
    });

    it("enforces colocated structure for features/send-feedback components", () => {
      const sendFeedbackComponents = getSubdirectories(SEND_FEEDBACK_FEATURES_DIR);
      expect(sendFeedbackComponents.length).toBeGreaterThanOrEqual(4);
      for (const comp of sendFeedbackComponents) {
        verifyColocatedStructure(SEND_FEEDBACK_FEATURES_DIR, comp);
      }
    });

    it("enforces colocated structure for new marketing pages", () => {
      verifyColocatedStructure(MARKETING_PAGES_DIR, "AiConnectionPage");
      verifyColocatedStructure(MARKETING_PAGES_DIR, "AreaPage");
      verifyColocatedStructure(MARKETING_PAGES_DIR, "FeaturesIndexPage");
    });

    it("E16: HeroFigure, IconTile and PageRules take all four files wherever they land", () => {
      // PR 2 of docs/design/e16-polish/PLAN.md adds these. Until then the check passes vacuously;
      // PR 2 moves them into the deliberately registered lists above once they exist.
      for (const name of ["HeroFigure", "IconTile", "PageRules"]) {
        for (const dir of [PRIMITIVES_DIR, PATTERNS_DIR]) {
          if (getSubdirectories(dir).includes(name)) {
            verifyColocatedStructure(dir, name);
          }
        }
      }
    });

    it("E16: the legacy FLP* layer is gone and may not return", () => {
      const repoRoot = path.resolve(__dirname, "../../../..");
      expect(
        fs.existsSync(path.join(repoRoot, "apps/web/app/components/core")),
        "apps/web/app/components/core must not exist",
      ).toBe(false);
      const LEGACY_IMPORT = /["'][^"']*components\/core(\/|["'])/;
      const FLP_IDENTIFIER = /\bFLP[A-Z]\w+/;
      const offenders: Array<string> = [];
      const walk = (dir: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            if (!["node_modules", "build"].includes(entry.name)) {
              walk(full);
            }
          } else if (/\.tsx?$/.test(entry.name) && !full.endsWith("architecture.laws.test.ts")) {
            const text = fs.readFileSync(full, "utf8");
            if (LEGACY_IMPORT.test(text) || FLP_IDENTIFIER.test(text)) {
              offenders.push(path.relative(repoRoot, full).split(path.sep).join("/"));
            }
          }
        }
      };
      walk(path.join(repoRoot, "apps/web/app"));
      expect(offenders.sort(), "no file under apps/web/app may use the legacy FLP* layer").toEqual(
        [],
      );
    });
  });

  describe("2. Design Token Boundaries Law", () => {
    it("ensures no new/consolidated component files reference deprecated semantic token paths", () => {
      const targetDirs = [
        FOUNDATIONS_DIR,
        PRIMITIVES_DIR,
        PATTERNS_DIR,
        CALCULATORS_DIR,
        AI_CONNECTIONS_FEATURES_DIR,
        MARKETING_COMPONENTS_DIR,
        MARKETING_PAGES_DIR,
      ];
      const deprecatedPatterns = [
        "financial.positive",
        "financial.negative",
        "financial.warning",
        "card.DEFAULT",
        "canvas.DEFAULT",
        "popover.DEFAULT",
        "text.destructive",
      ];

      for (const targetDir of targetDirs) {
        const subdirs = getSubdirectories(targetDir);
        for (const subdir of subdirs) {
          const compDir = path.join(targetDir, subdir);
          const files = fs
            .readdirSync(compDir)
            .filter((f) => f.endsWith(".tsx") || f.endsWith(".styles.ts"));

          for (const file of files) {
            const content = fs.readFileSync(path.join(compDir, file), "utf8");
            for (const dep of deprecatedPatterns) {
              expect(
                content.includes(dep),
                `File ${file} in ${subdir} should not reference deprecated token "${dep}"`,
              ).toBe(false);
            }
          }
        }
      }
    });

    it("ensures colocated MCP components in web and marketing contain zero inline style props, raw hex colours, or primitive token scales", () => {
      const strictDirs = [
        path.join(AI_CONNECTIONS_FEATURES_DIR, "McpConnectionCard"),
        path.join(MARKETING_PAGES_DIR, "AiConnectionPage"),
      ];
      const forbiddenTokens = ["var(--colors-", "style={{"];
      const primitiveTokenRegex = /\b(slate|indigo|emerald|amber|red|purple|cyan)\.[0-9]{2,3}\b/;
      const hexColorRegex = /#[0-9a-fA-F]{3,8}\b/;

      for (const compDir of strictDirs) {
        const files = fs
          .readdirSync(compDir)
          .filter(
            (f) =>
              (f.endsWith(".tsx") && !f.endsWith(".stories.tsx") && !f.endsWith(".test.tsx")) ||
              f.endsWith(".styles.ts"),
          );

        for (const file of files) {
          const content = fs.readFileSync(path.join(compDir, file), "utf8");
          for (const forbidden of forbiddenTokens) {
            expect(
              content.includes(forbidden),
              `File ${file} in ${path.basename(compDir)} must not use forbidden pattern "${forbidden}"`,
            ).toBe(false);
          }
          expect(
            primitiveTokenRegex.test(content),
            `File ${file} in ${path.basename(compDir)} must not reference primitive token scales`,
          ).toBe(false);
          expect(
            hexColorRegex.test(content),
            `File ${file} in ${path.basename(compDir)} must not contain raw hex color values`,
          ).toBe(false);
        }
      }
    });
    it("no component uses status.*.solid as a text colour", () => {
      // status.*.solid is a fill/graphic colour (3:1, SC 1.4.11). As text it is only guaranteed
      // when paired with text.onContrast. Use status.*.text for text. Icons are graphics, so
      // they may use solid. Paths are relative to the repo root.
      const ALLOWED: Record<string, string> = {};
      const repoRoot = path.resolve(__dirname, "../../../..");
      const roots = [path.join(repoRoot, "packages/ui/src")];
      for (const app of ["web", "marketing"]) {
        for (const sub of ["src", "app"]) {
          roots.push(path.join(repoRoot, "apps", app, sub));
        }
      }
      const files: Array<string> = [];
      const walk = (dir: string) => {
        if (!fs.existsSync(dir)) {
          return;
        }
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          if (entry.name === "node_modules" || entry.name === "styled-system") {
            continue;
          }
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            walk(full);
          } else if (
            /\.(ts|tsx)$/.test(entry.name) &&
            !/\.(test|stories)\.tsx?$/.test(entry.name)
          ) {
            files.push(full);
          }
        }
      };
      for (const root of roots) {
        walk(root);
      }
      expect(files.length).toBeGreaterThan(100);

      const textSolid = /\bcolor:\s*["']status\.[a-zA-Z]+\.solid["']/;
      const offenders = files
        .filter((f) => textSolid.test(fs.readFileSync(f, "utf8")))
        .map((f) => path.relative(repoRoot, f));
      const unexpected = offenders.filter((f) => !(f in ALLOWED));
      expect(
        unexpected,
        `status.*.solid used as text colour (use status.*.text): ${unexpected.join(", ")}`,
      ).toEqual([]);
      // Stale allowlist entries must be removed once the site is fixed.
      const stale = Object.keys(ALLOWED).filter((f) => !offenders.includes(f));
      expect(stale, `Allowlist entries no longer match: ${stale.join(", ")}`).toEqual([]);
    });
    it("no status hex used as text colour", () => {
      // #10b981 / #ef4444 / #f59e0b as `color` fail contrast; use status.*.text.
      const offenders = scanStatusText(/\bcolor:\s*["'](#10b981|#ef4444|#f59e0b)["']/i);
      expect(offenders, `status hex used as text colour: ${offenders.join(", ")}`).toEqual([]);
    });
    it("no bare destructive colour", () => {
      // Bare `destructive` text is the 500 shade and fails AA; use status.danger.text.
      const offenders = scanStatusText(/\bcolor:\s*["']destructive["']/);
      expect(offenders, `bare destructive colour: ${offenders.join(", ")}`).toEqual([]);
    });
    it("no bare primary background (text/icon-bearing fills use primary.solid)", () => {
      // `primary` (indigo.400 in dark) is only 2.77:1 against white text, so a fill that carries
      // text or an icon must use bg 'primary.solid' with color 'primary.foreground'. Bare
      // `primary` backgrounds are allowed only for graphic-only fills (SC 1.4.11, 3:1), listed
      // here with the count of matching lines per file. Paths are relative to the repo root.
      const ALLOWED: Record<string, { count: number; reason: string }> = {
        "packages/ui/src/primitives/ProgressBar/ProgressBar.styles.ts": {
          count: 1,
          reason: "progress fill (graphic)",
        },
        "packages/ui/src/primitives/Stepper/Stepper.styles.ts": {
          count: 3,
          reason:
            "Stepper.styles.ts: step connector (::after) and phone progress segments, graphic only, no text",
        },
        "apps/marketing/src/components/HomeStopControl/HomeStopControl.styles.ts": {
          count: 1,
          reason:
            "next-section circle as prototype 11 (teal fill in light, mint in dark): its icon in primary.foreground clears 6.3:1 in light and about 10:1 in dark (guard change, coordinator sign-off)",
        },
        "apps/web/app/components/navigation/NavigationProgress/NavigationProgress.styles.ts": {
          count: 1,
          reason:
            "the 2px page-loading bar: an empty div, graphic only, no text or icon; follows the app colour, 3:1 or more on canvas, card and hero in both themes (guard change, signed by an independent decider, 25 Dec 2026)",
        },
        "apps/web/app/features/intro/components/IntroTour/IntroTour.styles.ts": {
          count: 1,
          reason:
            "the current step dot (&[data-current]): an empty aria-hidden span beside the 'n of m' text, graphic only; follows the app colour, 3:1 or more on canvas, card and border.subtle in both themes (guard change, signed by an independent decider, 25 Dec 2026)",
        },
      };
      const repoRoot = path.resolve(__dirname, "../../../..");
      const roots = [
        path.join(repoRoot, "packages/ui/src"),
        path.join(repoRoot, "apps/web/app"),
        path.join(repoRoot, "apps/marketing/src"),
      ];
      const files: Array<string> = [];
      const walk = (dir: string) => {
        if (!fs.existsSync(dir)) {
          return;
        }
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          if (entry.name === "node_modules" || entry.name === "styled-system") {
            continue;
          }
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            walk(full);
          } else if (
            /\.(ts|tsx)$/.test(entry.name) &&
            !/\.(test|stories)\.tsx?$/.test(entry.name)
          ) {
            files.push(full);
          }
        }
      };
      for (const root of roots) {
        walk(root);
      }
      expect(files.length).toBeGreaterThan(100);

      const bareBg =
        /(bg|background|backgroundColor)["']?\s*:\s*[^,\n]*(["']primary["']|colors\.primary\)|colors-primary\))/;
      const found: Record<string, number> = {};
      for (const f of files) {
        const n = fs
          .readFileSync(f, "utf8")
          .split("\n")
          .filter((line) => bareBg.test(line)).length;
        if (n > 0) {
          found[path.relative(repoRoot, f)] = n;
        }
      }
      const unexpected = Object.entries(found)
        .filter(([f, n]) => n > (ALLOWED[f]?.count ?? 0))
        .map(([f]) => f);
      expect(
        unexpected,
        `bare primary background (use primary.solid + primary.foreground, or allowlist if graphic-only): ${unexpected.join(", ")}`,
      ).toEqual([]);
      const stale = Object.keys(ALLOWED).filter((f) => !(f in found));
      expect(stale, `Allowlist entries no longer match: ${stale.join(", ")}`).toEqual([]);
    });
  });
});
