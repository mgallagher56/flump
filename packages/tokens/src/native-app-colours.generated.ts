/**
 * The app colours people can pick, for the phone: generated, do not edit.
 *
 * Source: packages/tokens/src/appColours.ts.
 * Regenerate: bun run --cwd packages/tokens generate:tokens
 */

import type { AppColourName } from "./appColours.js";
import type { NativeTheme } from "./native.generated.js";

/** What a colour changes in one theme; everything else stays as mint has it. */
export type NativeAppColour = {
  readonly [Part in keyof NativeTheme]: Partial<NativeTheme[Part]>;
};

export const nativeAppColours: Readonly<
  Record<AppColourName, { readonly light: NativeAppColour; readonly dark: NativeAppColour }>
> = {
  sky: {
    light: {
      colors: {
        border: "#c9d8e4",
        "border.focusRing": "#1f6187",
        "border.hero": "#8ec6e3",
        "border.input": "#647e92",
        "border.section": "#c9d8e4",
        "border.strong": "#6c8598",
        "border.subtle": "#d7e3ec",
        "material.glass.border": "#c9d8e4",
        "material.glass.fill": "#f9fbfd",
        "material.paper.edge": "#c9d8e4",
        "material.paper.fill": "#f9fbfd",
        "material.pointerLight": "rgba(31, 97, 135, 0.08)",
        "material.stamp.paper": "#f9fbfd",
        primary: "#1f6187",
        "primary.border": "#5e89a5",
        "primary.emphasis": "#174865",
        "primary.subtle": "#d2e5f4",
        "primary.subtleHover": "rgba(193, 216, 233, 0.82)",
        surface: "#f9fbfd",
        "surface.canvas": "#eef4f9",
        "surface.card": "#f9fbfd",
        "surface.cardTranslucent": "rgba(249, 251, 253, 0.6)",
        "surface.hero": "#8ec6e3",
        "surface.hover": "rgba(31, 97, 135, 0.07)",
        "surface.mintCard": "#8ec6e3",
        "surface.slip": "#f9fbfd",
        "surface.subtle": "#e6eff6",
        "surface.sunken": "#e1ecf5",
        "surface.wash": "rgba(31, 97, 135, 0.14)",
        "surface.wash.soft": "rgba(31, 97, 135, 0.1)",
        "surface.wash.strong": "rgba(31, 97, 135, 0.16)",
        "text.heroFigure": "#0a2533",
        "text.onHero": "#0a2533",
      },
      shadows: {
        focus: "0 0 0 2px #f9fbfd, 0 0 0 4px #1f6187",
        heroGlow:
          "inset 0 1px 0 0 rgba(255, 255, 255, 0.64), inset 0 0 0 1px rgba(31, 97, 135, 0.18), 0 2px 4px 0 rgba(15, 42, 42, 0.08), 0 18px 36px -18px rgba(31, 97, 135, 0.45)",
        navPill:
          "inset 0 1px 0 0 rgba(255, 255, 255, 0.8), inset 0 0 0 1px rgba(31, 97, 135, 0.18), 0 2px 6px -2px rgba(15, 42, 42, 0.18)",
        paper: "inset 0 0 0 1px #c9d8e4, 0 22px 35px -19px rgba(15, 42, 42, 0.45)",
      },
      gradients: {
        stampDisc: {
          type: "radial",
          cx: 0.4,
          cy: 0.3,
          r: 0.922,
          stops: [
            { offset: 0, color: "#f9fcfb" },
            { offset: 0.72, color: "#f9fbfd" },
          ],
        },
      },
    },
    dark: {
      colors: {
        "border.focusRing": "#86c3e2",
        "border.hero": "#2d789a",
        "material.pointerLight": "rgba(134, 195, 226, 0.06)",
        primary: "#86c3e2",
        "primary.border": "#608192",
        "primary.emphasis": "#abdaf2",
        "primary.foreground": "#0b2636",
        "primary.hover": "#abdaf2",
        "primary.solid": "#86c3e2",
        "primary.subtle": "#25323a",
        "primary.subtleHover": "rgba(46, 63, 72, 0.82)",
        "surface.hero": "#0e4359",
        "surface.wash": "rgba(134, 195, 226, 0.14)",
        "surface.wash.soft": "rgba(134, 195, 226, 0.1)",
        "surface.wash.strong": "rgba(134, 195, 226, 0.16)",
      },
      shadows: {
        focus: "0 0 0 2px #1d2128, 0 0 0 4px #86c3e2",
        heroGlow:
          "inset 0 1px 0 0 rgba(255, 255, 255, 0.08), inset 0 0 0 1px rgba(134, 195, 226, 0.18), 0 2px 4px 0 rgba(0, 0, 0, 0.08), 0 18px 36px -18px rgba(134, 195, 226, 0.45)",
        navPill:
          "inset 0 1px 0 0 rgba(255, 255, 255, 0.1), inset 0 0 0 1px rgba(134, 195, 226, 0.18), 0 2px 6px -2px rgba(0, 0, 0, 0.18)",
        radioChecked:
          "inset 0 0 0 1px #86c3e2, inset 0 1px 0 0 rgba(255, 255, 255, 0.1), 0 4px 12px -6px rgba(0, 0, 0, 0.25)",
      },
      gradients: {},
    },
  },
  cobalt: {
    light: {
      colors: {
        border: "#cbd6e9",
        "border.focusRing": "#33589e",
        "border.hero": "#9dbdf4",
        "border.input": "#677999",
        "border.section": "#cbd6e9",
        "border.strong": "#70819f",
        "border.subtle": "#d8e1f0",
        "material.glass.border": "#cbd6e9",
        "material.glass.fill": "#f9fbfd",
        "material.paper.edge": "#cbd6e9",
        "material.paper.fill": "#f9fbfd",
        "material.pointerLight": "rgba(51, 88, 158, 0.08)",
        "material.stamp.paper": "#f9fbfd",
        primary: "#33589e",
        "primary.border": "#6682b2",
        "primary.emphasis": "#274172",
        "primary.subtle": "#d5e2fa",
        "primary.subtleHover": "rgba(196, 212, 241, 0.82)",
        surface: "#f9fbfd",
        "surface.canvas": "#eff3fb",
        "surface.card": "#f9fbfd",
        "surface.cardTranslucent": "rgba(249, 251, 253, 0.6)",
        "surface.hero": "#9dbdf4",
        "surface.hover": "rgba(51, 88, 158, 0.07)",
        "surface.mintCard": "#9dbdf4",
        "surface.slip": "#f9fbfd",
        "surface.subtle": "#e5ecf8",
        "surface.sunken": "#e2eafa",
        "surface.wash": "rgba(51, 88, 158, 0.14)",
        "surface.wash.soft": "rgba(51, 88, 158, 0.1)",
        "surface.wash.strong": "rgba(51, 88, 158, 0.16)",
        "text.heroFigure": "#0c1f42",
        "text.onHero": "#0c1f42",
      },
      shadows: {
        focus: "0 0 0 2px #f9fbfd, 0 0 0 4px #33589e",
        heroGlow:
          "inset 0 1px 0 0 rgba(255, 255, 255, 0.64), inset 0 0 0 1px rgba(51, 88, 158, 0.18), 0 2px 4px 0 rgba(15, 42, 42, 0.08), 0 18px 36px -18px rgba(51, 88, 158, 0.45)",
        navPill:
          "inset 0 1px 0 0 rgba(255, 255, 255, 0.8), inset 0 0 0 1px rgba(51, 88, 158, 0.18), 0 2px 6px -2px rgba(15, 42, 42, 0.18)",
        paper: "inset 0 0 0 1px #cbd6e9, 0 22px 35px -19px rgba(15, 42, 42, 0.45)",
      },
      gradients: {
        stampDisc: {
          type: "radial",
          cx: 0.4,
          cy: 0.3,
          r: 0.922,
          stops: [
            { offset: 0, color: "#f9fcfb" },
            { offset: 0.72, color: "#f9fbfd" },
          ],
        },
      },
    },
    dark: {
      colors: {
        "border.focusRing": "#94b8f8",
        "border.hero": "#4a70b4",
        "material.pointerLight": "rgba(148, 184, 248, 0.06)",
        primary: "#94b8f8",
        "primary.border": "#677b9e",
        "primary.emphasis": "#b9d2ff",
        "primary.foreground": "#0b1d41",
        "primary.hover": "#b9d2ff",
        "primary.solid": "#94b8f8",
        "primary.subtle": "#27303f",
        "primary.subtleHover": "rgba(49, 60, 79, 0.82)",
        "surface.hero": "#243d6a",
        "surface.wash": "rgba(148, 184, 248, 0.14)",
        "surface.wash.soft": "rgba(148, 184, 248, 0.1)",
        "surface.wash.strong": "rgba(148, 184, 248, 0.16)",
      },
      shadows: {
        focus: "0 0 0 2px #1d2128, 0 0 0 4px #94b8f8",
        heroGlow:
          "inset 0 1px 0 0 rgba(255, 255, 255, 0.08), inset 0 0 0 1px rgba(148, 184, 248, 0.18), 0 2px 4px 0 rgba(0, 0, 0, 0.08), 0 18px 36px -18px rgba(148, 184, 248, 0.45)",
        navPill:
          "inset 0 1px 0 0 rgba(255, 255, 255, 0.1), inset 0 0 0 1px rgba(148, 184, 248, 0.18), 0 2px 6px -2px rgba(0, 0, 0, 0.18)",
        radioChecked:
          "inset 0 0 0 1px #94b8f8, inset 0 1px 0 0 rgba(255, 255, 255, 0.1), 0 4px 12px -6px rgba(0, 0, 0, 0.25)",
      },
      gradients: {},
    },
  },
  violet: {
    light: {
      colors: {
        border: "#d8d1e6",
        "border.focusRing": "#654f92",
        "border.hero": "#bdaae3",
        "border.input": "#7f7396",
        "border.section": "#d8d1e6",
        "border.strong": "#867b9c",
        "border.subtle": "#e3deee",
        "material.glass.border": "#d8d1e6",
        "material.glass.fill": "#fbfafd",
        "material.paper.edge": "#d8d1e6",
        "material.paper.fill": "#fbfafd",
        "material.pointerLight": "rgba(101, 79, 146, 0.08)",
        "material.stamp.paper": "#fbfafd",
        primary: "#654f92",
        "primary.border": "#887aab",
        "primary.emphasis": "#49396a",
        "primary.subtle": "#e6ddf7",
        "primary.subtleHover": "rgba(216, 206, 237, 0.82)",
        surface: "#fbfafd",
        "surface.canvas": "#f3f1f9",
        "surface.card": "#fbfafd",
        "surface.cardTranslucent": "rgba(251, 250, 253, 0.6)",
        "surface.hero": "#bdaae3",
        "surface.hover": "rgba(101, 79, 146, 0.07)",
        "surface.mintCard": "#bdaae3",
        "surface.slip": "#fbfafd",
        "surface.subtle": "#ece8f5",
        "surface.sunken": "#ece7f7",
        "surface.wash": "rgba(101, 79, 146, 0.14)",
        "surface.wash.soft": "rgba(101, 79, 146, 0.1)",
        "surface.wash.strong": "rgba(101, 79, 146, 0.16)",
        "text.heroFigure": "#241742",
        "text.onHero": "#241742",
      },
      shadows: {
        focus: "0 0 0 2px #fbfafd, 0 0 0 4px #654f92",
        heroGlow:
          "inset 0 1px 0 0 rgba(255, 255, 255, 0.64), inset 0 0 0 1px rgba(101, 79, 146, 0.18), 0 2px 4px 0 rgba(15, 42, 42, 0.08), 0 18px 36px -18px rgba(101, 79, 146, 0.45)",
        navPill:
          "inset 0 1px 0 0 rgba(255, 255, 255, 0.8), inset 0 0 0 1px rgba(101, 79, 146, 0.18), 0 2px 6px -2px rgba(15, 42, 42, 0.18)",
        paper: "inset 0 0 0 1px #d8d1e6, 0 22px 35px -19px rgba(15, 42, 42, 0.45)",
      },
      gradients: {
        stampDisc: {
          type: "radial",
          cx: 0.4,
          cy: 0.3,
          r: 0.922,
          stops: [
            { offset: 0, color: "#f9fcfb" },
            { offset: 0.72, color: "#fbfafd" },
          ],
        },
      },
    },
    dark: {
      colors: {
        "border.focusRing": "#b9a4e8",
        "border.hero": "#7c64ab",
        "material.pointerLight": "rgba(185, 164, 232, 0.06)",
        primary: "#b9a4e8",
        "primary.border": "#7f749a",
        "primary.emphasis": "#d8c8fe",
        "primary.foreground": "#221640",
        "primary.hover": "#d8c8fe",
        "primary.solid": "#b9a4e8",
        "primary.subtle": "#322d3d",
        "primary.subtleHover": "rgba(62, 55, 76, 0.82)",
        "surface.hero": "#453564",
        "surface.wash": "rgba(185, 164, 232, 0.14)",
        "surface.wash.soft": "rgba(185, 164, 232, 0.1)",
        "surface.wash.strong": "rgba(185, 164, 232, 0.16)",
      },
      shadows: {
        focus: "0 0 0 2px #1d2128, 0 0 0 4px #b9a4e8",
        heroGlow:
          "inset 0 1px 0 0 rgba(255, 255, 255, 0.08), inset 0 0 0 1px rgba(185, 164, 232, 0.18), 0 2px 4px 0 rgba(0, 0, 0, 0.08), 0 18px 36px -18px rgba(185, 164, 232, 0.45)",
        navPill:
          "inset 0 1px 0 0 rgba(255, 255, 255, 0.1), inset 0 0 0 1px rgba(185, 164, 232, 0.18), 0 2px 6px -2px rgba(0, 0, 0, 0.18)",
        radioChecked:
          "inset 0 0 0 1px #b9a4e8, inset 0 1px 0 0 rgba(255, 255, 255, 0.1), 0 4px 12px -6px rgba(0, 0, 0, 0.25)",
      },
      gradients: {},
    },
  },
  orchid: {
    light: {
      colors: {
        border: "#e1d0e1",
        "border.focusRing": "#7f4384",
        "border.hero": "#dbacde",
        "border.input": "#8b708c",
        "border.section": "#e1d0e1",
        "border.strong": "#927893",
        "border.subtle": "#eaddea",
        "material.glass.border": "#e1d0e1",
        "material.glass.fill": "#fcfafc",
        "material.paper.edge": "#e1d0e1",
        "material.paper.fill": "#fcfafc",
        "material.pointerLight": "rgba(127, 67, 132, 0.08)",
        "material.stamp.paper": "#fcfafc",
        primary: "#7f4384",
        "primary.border": "#9c739f",
        "primary.emphasis": "#5c325f",
        "primary.subtle": "#f0dbf1",
        "primary.subtleHover": "rgba(229, 204, 230, 0.82)",
        surface: "#fcfafc",
        "surface.canvas": "#f7f1f8",
        "surface.card": "#fcfafc",
        "surface.cardTranslucent": "rgba(252, 250, 252, 0.6)",
        "surface.hero": "#dbacde",
        "surface.hover": "rgba(127, 67, 132, 0.07)",
        "surface.mintCard": "#dbacde",
        "surface.slip": "#fcfafc",
        "surface.subtle": "#f3e8f3",
        "surface.sunken": "#f3e6f3",
        "surface.wash": "rgba(127, 67, 132, 0.14)",
        "surface.wash.soft": "rgba(127, 67, 132, 0.1)",
        "surface.wash.strong": "rgba(127, 67, 132, 0.16)",
        "text.heroFigure": "#331435",
        "text.onHero": "#331435",
      },
      shadows: {
        focus: "0 0 0 2px #fcfafc, 0 0 0 4px #7f4384",
        heroGlow:
          "inset 0 1px 0 0 rgba(255, 255, 255, 0.64), inset 0 0 0 1px rgba(127, 67, 132, 0.18), 0 2px 4px 0 rgba(15, 42, 42, 0.08), 0 18px 36px -18px rgba(127, 67, 132, 0.45)",
        navPill:
          "inset 0 1px 0 0 rgba(255, 255, 255, 0.8), inset 0 0 0 1px rgba(127, 67, 132, 0.18), 0 2px 6px -2px rgba(15, 42, 42, 0.18)",
        paper: "inset 0 0 0 1px #e1d0e1, 0 22px 35px -19px rgba(15, 42, 42, 0.45)",
      },
      gradients: {
        stampDisc: {
          type: "radial",
          cx: 0.4,
          cy: 0.3,
          r: 0.922,
          stops: [
            { offset: 0, color: "#f9fcfb" },
            { offset: 0.72, color: "#fcfafc" },
          ],
        },
      },
    },
    dark: {
      colors: {
        "border.focusRing": "#dca5df",
        "border.hero": "#965b9a",
        "material.pointerLight": "rgba(220, 165, 223, 0.06)",
        primary: "#dca5df",
        "primary.border": "#8f7090",
        "primary.emphasis": "#eec3f1",
        "primary.foreground": "#311333",
        "primary.hover": "#eec3f1",
        "primary.solid": "#dca5df",
        "primary.subtle": "#382b39",
        "primary.subtleHover": "rgba(70, 54, 71, 0.82)",
        "surface.hero": "#562f59",
        "surface.wash": "rgba(220, 165, 223, 0.14)",
        "surface.wash.soft": "rgba(220, 165, 223, 0.1)",
        "surface.wash.strong": "rgba(220, 165, 223, 0.16)",
      },
      shadows: {
        focus: "0 0 0 2px #1d2128, 0 0 0 4px #dca5df",
        heroGlow:
          "inset 0 1px 0 0 rgba(255, 255, 255, 0.08), inset 0 0 0 1px rgba(220, 165, 223, 0.18), 0 2px 4px 0 rgba(0, 0, 0, 0.08), 0 18px 36px -18px rgba(220, 165, 223, 0.45)",
        navPill:
          "inset 0 1px 0 0 rgba(255, 255, 255, 0.1), inset 0 0 0 1px rgba(220, 165, 223, 0.18), 0 2px 6px -2px rgba(0, 0, 0, 0.18)",
        radioChecked:
          "inset 0 0 0 1px #dca5df, inset 0 1px 0 0 rgba(255, 255, 255, 0.1), 0 4px 12px -6px rgba(0, 0, 0, 0.25)",
      },
      gradients: {},
    },
  },
  rose: {
    light: {
      colors: {
        border: "#e6d0d6",
        "border.focusRing": "#93395c",
        "border.hero": "#e8acbd",
        "border.input": "#936f79",
        "border.section": "#e6d0d6",
        "border.strong": "#997781",
        "border.subtle": "#eddce0",
        "material.glass.border": "#e6d0d6",
        "material.glass.fill": "#fdfafb",
        "material.paper.edge": "#e6d0d6",
        "material.paper.fill": "#fdfafb",
        "material.pointerLight": "rgba(147, 57, 92, 0.08)",
        "material.stamp.paper": "#fdfafb",
        primary: "#93395c",
        "primary.border": "#a87082",
        "primary.emphasis": "#662f43",
        "primary.subtle": "#f5dae2",
        "primary.subtleHover": "rgba(236, 202, 212, 0.82)",
        surface: "#fdfafb",
        "surface.canvas": "#f9f1f3",
        "surface.card": "#fdfafb",
        "surface.cardTranslucent": "rgba(253, 250, 251, 0.6)",
        "surface.hero": "#e8acbd",
        "surface.hover": "rgba(147, 57, 92, 0.07)",
        "surface.mintCard": "#e8acbd",
        "surface.slip": "#fdfafb",
        "surface.subtle": "#f5e7eb",
        "surface.sunken": "#f6e5ea",
        "surface.wash": "rgba(147, 57, 92, 0.14)",
        "surface.wash.soft": "rgba(147, 57, 92, 0.1)",
        "surface.wash.strong": "rgba(147, 57, 92, 0.16)",
        "text.heroFigure": "#3d1223",
        "text.onHero": "#3d1223",
      },
      shadows: {
        focus: "0 0 0 2px #fdfafb, 0 0 0 4px #93395c",
        heroGlow:
          "inset 0 1px 0 0 rgba(255, 255, 255, 0.64), inset 0 0 0 1px rgba(147, 57, 92, 0.18), 0 2px 4px 0 rgba(15, 42, 42, 0.08), 0 18px 36px -18px rgba(147, 57, 92, 0.45)",
        navPill:
          "inset 0 1px 0 0 rgba(255, 255, 255, 0.8), inset 0 0 0 1px rgba(147, 57, 92, 0.18), 0 2px 6px -2px rgba(15, 42, 42, 0.18)",
        paper: "inset 0 0 0 1px #e6d0d6, 0 22px 35px -19px rgba(15, 42, 42, 0.45)",
      },
      gradients: {
        stampDisc: {
          type: "radial",
          cx: 0.4,
          cy: 0.3,
          r: 0.922,
          stops: [
            { offset: 0, color: "#f9fcfb" },
            { offset: 0.72, color: "#fdfafb" },
          ],
        },
      },
    },
    dark: {
      colors: {
        "border.focusRing": "#eda3b7",
        "border.hero": "#a65870",
        "material.pointerLight": "rgba(237, 163, 183, 0.06)",
        primary: "#eda3b7",
        "primary.border": "#976e79",
        "primary.emphasis": "#fbc0cf",
        "primary.foreground": "#3a1020",
        "primary.hover": "#fbc0cf",
        "primary.solid": "#eda3b7",
        "primary.subtle": "#3c2b2f",
        "primary.subtleHover": "rgba(75, 53, 59, 0.82)",
        "surface.hero": "#612d3e",
        "surface.wash": "rgba(237, 163, 183, 0.14)",
        "surface.wash.soft": "rgba(237, 163, 183, 0.1)",
        "surface.wash.strong": "rgba(237, 163, 183, 0.16)",
      },
      shadows: {
        focus: "0 0 0 2px #1d2128, 0 0 0 4px #eda3b7",
        heroGlow:
          "inset 0 1px 0 0 rgba(255, 255, 255, 0.08), inset 0 0 0 1px rgba(237, 163, 183, 0.18), 0 2px 4px 0 rgba(0, 0, 0, 0.08), 0 18px 36px -18px rgba(237, 163, 183, 0.45)",
        navPill:
          "inset 0 1px 0 0 rgba(255, 255, 255, 0.1), inset 0 0 0 1px rgba(237, 163, 183, 0.18), 0 2px 6px -2px rgba(0, 0, 0, 0.18)",
        radioChecked:
          "inset 0 0 0 1px #eda3b7, inset 0 1px 0 0 rgba(255, 255, 255, 0.1), 0 4px 12px -6px rgba(0, 0, 0, 0.25)",
      },
      gradients: {},
    },
  },
};
