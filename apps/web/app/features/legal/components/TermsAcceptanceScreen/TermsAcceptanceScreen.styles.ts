import { cva } from "@repo/ui/styled-system/css";

const DESKTOP_TERMS = "@media (min-width: 62rem)";

export const screenWrap = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "4",
    paddingY: { base: "6", md: "10" },
  },
  variants: {
    split: {
      false: {},
      true: {
        [DESKTOP_TERMS]: {
          display: "grid",
          gridTemplateColumns: "minmax(0, 1fr) minmax(0, 560px)",
          gridTemplateAreas: '"art card" "art data" "art out"',
          columnGap: "14",
          rowGap: "4",
          alignItems: "start",
          maxWidth: "1120px",
          marginInline: "auto",
          paddingTop: "6",
          paddingBottom: "16",
        },
      },
    },
  },
  defaultVariants: { split: false },
});

export const welcomePanel = cva({
  base: {
    // Visual-only placement above the terms card on phones; DOM order stays terms-first for screen readers.
    order: -1,
    display: "grid",
    position: "relative",
    width: "100%",
    maxWidth: "36rem",
    minHeight: "0",
    // On a phone the words start below the orbs (54px tall, 14px down), whatever the text size.
    pt: "20",
    pb: "6",
    px: "5",
    borderRadius: "tray",
    isolation: "isolate",
    overflow: "hidden",
    backgroundColor: "surface.canvas",
    backgroundImage:
      "var(--grain-standard, none), radial-gradient(120% 120% at 0% 0%, token(colors.surface.wash), transparent 60%)",
    alignContent: "center",
    justifyItems: "start",
    gap: "4.5",
    [DESKTOP_TERMS]: {
      order: 0,
      gridArea: "art",
      maxWidth: "none",
      minHeight: "360px",
      pt: "10",
      pb: "10",
      px: "8",
    },
    _highContrast: {
      backgroundImage: "none",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "CanvasText",
    },
    _print: { backgroundImage: "none" },
  },
});

export const welcomeKicker = cva({
  base: {
    textStyle: "pageTitle",
    margin: 0,
    maxWidth: "14ch",
    color: "text.primary",
  },
});

export const welcomeLead = cva({
  base: {
    margin: 0,
    maxWidth: "34ch",
    textStyle: "body.lg",
    color: "text.secondary",
  },
});

export const welcomePicture = cva({
  base: {
    // Shown only on desktop. The size, tilt and gap sit in the base (they do nothing while it is
    // hidden), so they reuse classes other pages already ship instead of adding desktop-only ones.
    display: "none",
    width: "min(280px, 100%)",
    rotate: "-2deg",
    marginTop: "2",
    [DESKTOP_TERMS]: { display: "block" },
  },
});

export const welcomeOrbs = cva({
  base: {
    position: "absolute",
    width: "112px",
    height: "56px",
    top: "3.5",
    right: "3.5",
    zIndex: -1,
    pointerEvents: "none",
    "& > span": { position: "absolute" },
    [DESKTOP_TERMS]: {
      top: "auto",
      bottom: "36px",
      right: "28px",
      width: "220px",
      height: "128px",
      scale: "0.72",
      transformOrigin: "100% 100%",
    },
    _highContrast: { display: "none" },
    _print: { display: "none" },
  },
});

export const welcomeOrb1 = cva({
  base: {
    "--orb-size": "48px",
    right: "22px",
    top: "0",
    [DESKTOP_TERMS]: { "--orb-size": "92px", right: "44px", top: "8px" },
  },
});

export const welcomeOrb2 = cva({
  base: {
    "--orb-size": "24px",
    right: "0",
    top: "30px",
    [DESKTOP_TERMS]: { "--orb-size": "40px", top: "78px" },
  },
});

export const welcomeOrb3 = cva({
  base: {
    "--orb-size": "16px",
    right: "80px",
    top: "34px",
    [DESKTOP_TERMS]: { "--orb-size": "26px", right: "160px", top: "74px" },
  },
});

export const welcomeOrb4 = cva({
  base: {
    display: "none",
    "--orb-size": "16px",
    right: "150px",
    top: "14px",
    [DESKTOP_TERMS]: { display: "block" },
  },
});

export const screenCard = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    width: "100%",
    maxWidth: "36rem",
    padding: "7",
  },
  variants: {
    split: {
      false: {},
      true: { [DESKTOP_TERMS]: { gridArea: "card", maxWidth: "none" } },
    },
  },
  defaultVariants: { split: false },
});

export const heading = cva({
  base: { textStyle: "heading.xl", color: "text.primary", margin: 0 },
});

export const copy = cva({
  // Versions and dates appear in the prose.
  base: {
    textStyle: "body.md",
    color: "text.secondary",
    margin: 0,
    fontVariantNumeric: "tabular-nums",
  },
});

export const actions = cva({
  base: { display: "flex", flexDirection: "column", gap: "4" },
});

/** The optional news box, set apart from the agreement by its own border. */
export const newsGroup = cva({
  base: {
    margin: 0,
    padding: "4",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border.subtle",
    borderRadius: "md",
  },
});

export const newsLegend = cva({
  base: { textStyle: "body.sm", color: "text.secondary", paddingX: "1" },
});

export const legalLink = cva({
  base: {
    color: "primary",
    textDecoration: "underline",
    textUnderlineOffset: "2px",
    _hover: { color: "primary.emphasis" },
    _focusVisible: { outline: "2px solid", outlineColor: "border.focusRing", outlineOffset: "2px" },
  },
});

/** Says a link opens in a new tab, for screen readers only. */
export const srOnly = cva({ base: { srOnly: true } });

export const dataStack = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    width: "100%",
    maxWidth: "36rem",
    // Reaches into settings' DataExportSection/DeleteAccountSection/PageSection. W4 has since
    // given those two sections a `compact` prop (the Settings Data tab's look), but the terms rows
    // do not pass it yet, so these rules still apply. A follow-up can pass `compact` and keep only
    // the rules it does not cover.
    '& section > [id$="-header"]': {
      borderBottomWidth: "0",
      paddingBottom: "1",
      marginBottom: "0",
    },
    "& [data-tile-tone]": { display: "none" },
    "& h2": { textStyle: "heading.sm" },
    "& [data-card]": { width: "fit-content", py: "2.5", px: "3" },
  },
  variants: {
    split: {
      false: {},
      true: { [DESKTOP_TERMS]: { gridArea: "data", maxWidth: "none" } },
    },
  },
  defaultVariants: { split: false },
});

export const logoutForm = cva({
  base: {
    width: "100%",
    maxWidth: "36rem",
  },
  variants: {
    split: {
      false: {},
      true: { [DESKTOP_TERMS]: { gridArea: "out", maxWidth: "none" } },
    },
  },
  defaultVariants: { split: false },
});
