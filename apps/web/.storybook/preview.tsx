import { emulateForcedColours } from "@repo/ui/testing";
import { SECTION_OPEN_STORAGE_KEY } from "@repo/ui";
import type { Preview } from "@storybook/react";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import enCommon from "../public/locales/en/common.json";
import { StorybookRouterContext } from "./react-router-mock";
import "@repo/ui/fonts.css";
import "../app/index.css";
import "@repo/ui/grain.css";
import "@repo/ui/orbs.css";
import "@repo/ui/app-look.css";

// Initialize i18next for Storybook
void i18n.use(initReactI18next).init({
  resources: {
    en: {
      common: enCommon,
    },
  },
  lng: "en",
  fallbackLng: "en",
  defaultNS: "common",
  interpolation: {
    escapeValue: false,
  },
});

const preview: Preview = {
  // Humans get side-by-side; the test project sets VITE_SB_THEME so axe sees one theme tree.
  initialGlobals: { theme: import.meta.env.VITE_SB_THEME ?? "side-by-side" },
  // A story with `forcedColors: "active"` renders in forced colours under the Storybook test
  // runner, and every other story without them (@repo/ui/testing, forcedColours.ts). Each story
  // sets its own mode rather than trusting a cleanup: the emulation belongs to the runner's page,
  // which runs file after file, and no cleanup runs after a file's last story.
  beforeEach: async ({ parameters }) => {
    await emulateForcedColours(parameters.forcedColors === "active" ? "active" : "none");
    // Every story starts from each section's default, not from one an earlier story opened.
    window.localStorage.removeItem(SECTION_OPEN_STORAGE_KEY);
  },
  globalTypes: {
    theme: {
      description: "Theme selector for components",
      defaultValue: "side-by-side",
      toolbar: {
        title: "Theme Mode",
        icon: "circlehollow",
        items: [
          { value: "side-by-side", title: "Side-by-Side (Light & Dark)", icon: "mirror" },
          { value: "light", title: "Light Mode", icon: "sun" },
          { value: "dark", title: "Dark Mode", icon: "moon" },
        ],
        dynamicTitle: true,
      },
    },
  },
  parameters: {
    options: {
      // E16 plan 4.6: the six top-level groups, in this order. Groups not listed sort after them.
      storySort: {
        order: [
          "1. Foundations",
          "2. Primitives",
          "3. Patterns",
          "4. Charts",
          "5. Calculators",
          "6. Pages",
        ],
      },
    },
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
    a11y: {
      // E8 gate: fail stories on axe violations. Waive per story only (see ratchets/a11y-waivers).
      test: "error",
    },
    backgrounds: {
      default: "canvas",
      values: [
        {
          name: "canvas",
          value: "#eef6f3",
        },
        {
          name: "dark",
          value: "#14171c",
        },
      ],
    },
  },
  decorators: [
    (Story, context) => {
      const selectedTheme = context.globals.theme || "side-by-side";
      // The theme belongs on <html>, as the app's theme script puts it: with no data-theme on the
      // root, the JS-off dark condition (D30, `prefers-color-scheme: dark`) would turn the light
      // pane dark on a dark OS. Side by side, the root is light and the dark pane's `.dark`
      // wrapper re-declares the dark tokens for its own subtree.
      if (typeof document !== "undefined") {
        const rootDark = selectedTheme === "dark";
        document.documentElement.setAttribute("data-theme", rootDark ? "dark" : "light");
        document.documentElement.classList.toggle("dark", rootDark);
        // The web app's look (`data-look="app"`, as apps/web/app/root.tsx sets it) for every story
        // but the marketing site's, which keep the approved marketing look.
        const marketingStory = String(context.parameters.fileName ?? "").includes(
          "apps/marketing/",
        );
        if (marketingStory) {
          document.documentElement.removeAttribute("data-look");
        } else {
          document.documentElement.setAttribute("data-look", "app");
        }
      }
      const routerParams = context.parameters.router || {};
      const routerValue = {
        loaderData: routerParams.loaderData || {},
        fetcher: routerParams.fetcher || {
          submit: () => {},
          state: routerParams.fetcherState || "idle",
          Form: ({ children, ...props }: any) => <form {...props}>{children}</form>,
        },
        navigate: () => {},
        location: routerParams.location,
      };

      if (selectedTheme === "side-by-side") {
        return (
          <StorybookRouterContext.Provider value={routerValue}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                minHeight: "100vh",
                width: "100%",
                fontFamily: "var(--fonts-sans, 'Inter Variable', 'Inter', sans-serif)",
              }}
            >
              {/* Light Mode Pane */}
              <div
                data-theme="light"
                style={{
                  backgroundColor: "var(--colors-surface-canvas)",
                  color: "var(--colors-text-primary)",
                  padding: "24px",
                  borderRight: "1px solid var(--colors-border)",
                  minHeight: "100vh",
                }}
              >
                <div
                  style={{
                    fontSize: "11px",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.08em",
                    color: "var(--colors-text-muted)",
                    marginBottom: "16px",
                  }}
                >
                  ☀️ Light Mode (surface.canvas)
                </div>
                <Story />
              </div>

              {/* Dark Mode Pane */}
              <div
                className="dark"
                data-theme="dark"
                style={{
                  backgroundColor: "var(--colors-surface-canvas)",
                  color: "var(--colors-text-primary)",
                  padding: "24px",
                  minHeight: "100vh",
                }}
              >
                <div
                  style={{
                    fontSize: "11px",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.08em",
                    color: "var(--colors-text-muted)",
                    marginBottom: "16px",
                  }}
                >
                  🌙 Dark Mode (surface.canvas)
                </div>
                <Story />
              </div>
            </div>
          </StorybookRouterContext.Provider>
        );
      }

      const isDark = selectedTheme === "dark";

      return (
        <StorybookRouterContext.Provider value={routerValue}>
          <div
            className={isDark ? "dark" : ""}
            data-theme={isDark ? "dark" : "light"}
            style={{
              fontFamily: "var(--fonts-sans, 'Inter Variable', 'Inter', sans-serif)",
              backgroundColor: "var(--colors-surface-canvas)",
              color: "var(--colors-text-primary)",
              padding: "24px",
              minHeight: "100vh",
            }}
          >
            <Story />
          </div>
        </StorybookRouterContext.Provider>
      );
    },
  ],
};

export default preview;
