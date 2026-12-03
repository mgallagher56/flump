import { sva } from "@repo/ui/styled-system/css";

const WIDE_ONBOARDING = "@media (min-width: 70rem)";
const NARROW_PHONE = "@media (max-width: 22.5rem)";

const stepEnterAnimation = (animationName: "slideUp" | "sheetUp") =>
  ({
    "&[data-step-enter]": {
      _motionSafe: {
        "html:not([data-motion=reduce]) &": {
          animationName,
          animationDuration: "step",
          animationTimingFunction: "enter",
          animationFillMode: "both",
        },
      },
      _motionReduce: { animation: "none" },
    },
  }) as const;

export const onboardingFlowRecipe = sva({
  slots: [
    "page",
    "artPanel",
    "artOrbs",
    "orb1",
    "orb2",
    "orb3",
    "artCaption",
    "artStepCount",
    "artStepTitle",
    "artPicture",
    "inner",
    "progressCard",
    "alert",
    "card",
    "stepStage",
  ],
  base: {
    page: {
      // Fill the space below the app header from md up; on phones let the content set the height.
      // The app shell's <main> (root.tsx) adds paddingTop token 6 from md and, under lg, a bottom
      // padding of the bottom-bar offset plus the safe area; subtract both so the page never
      // scrolls by that padding. Keep these in step with root.tsx.
      minHeight: {
        base: "auto",
        md: "calc(100dvh - var(--app-header-offset, 0px) - token(spacing.6) - var(--app-bottom-bar-offset, 0px) - env(safe-area-inset-bottom, 0px))",
      },
      backgroundColor: "surface.canvas",
      backgroundImage:
        "radial-gradient(1200px 520px at 20% -120px, token(colors.surface.wash.soft), transparent 70%)",
      backgroundRepeat: "no-repeat",
      color: "text.primary",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      px: { base: "4", md: "8" },
      // The app shell already adds the gap below the header.
      pt: { base: "0", md: "4" },
      pb: { base: "4", md: "10" },
      [WIDE_ONBOARDING]: {
        display: "grid",
        gridTemplateColumns: "minmax(320px, 440px) minmax(0, 760px)",
        justifyContent: "center",
        alignItems: "start",
        columnGap: "14",
        px: "8",
      },
      _highContrast: { backgroundImage: "none" },
      _print: { backgroundImage: "none" },
    },
    artPanel: {
      position: "relative",
      width: "100%",
      maxWidth: "760px",
      height: "auto",
      padding: "4",
      marginBottom: "3",
      borderRadius: "tray",
      // Never clip the 280px document picture below 70rem (STYLE-GUIDE 8.3); orbs clip inside artOrbs.
      overflow: "visible",
      pointerEvents: "none",
      backgroundColor: "surface.cardTranslucent",
      backgroundImage:
        "var(--grain-standard, none), radial-gradient(110% 110% at 10% 0%, token(colors.surface.wash.strong), transparent 62%)",
      [NARROW_PHONE]: {
        paddingInline: "0",
      },
      [WIDE_ONBOARDING]: {
        position: "sticky",
        top: "12",
        alignSelf: "start",
        maxWidth: "none",
        height: "560px",
        padding: "0",
        marginTop: "32",
        marginBottom: "0",
        overflow: "visible",
        boxShadow: "depth",
      },
      _highContrast: {
        backgroundImage: "none",
        borderWidth: "1px",
        borderStyle: "solid",
        borderColor: "CanvasText",
      },
      _print: { backgroundImage: "none" },
    },
    artOrbs: {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      overflow: "hidden",
      pointerEvents: "none",
      [WIDE_ONBOARDING]: { overflow: "visible" },
      _highContrast: { display: "none" },
      _print: { display: "none" },
    },
    orb1: {
      position: "absolute",
      "--orb-size": "96px",
      left: "18px",
      top: "26px",
      [WIDE_ONBOARDING]: {
        "--orb-size": "150px",
        left: "-36px",
        top: "-30px",
      },
    },
    orb2: {
      position: "absolute",
      "--orb-size": "44px",
      left: "110px",
      top: "18px",
      [WIDE_ONBOARDING]: {
        "--orb-size": "70px",
        left: "auto",
        right: "26px",
        top: "36px",
      },
    },
    orb3: {
      position: "absolute",
      "--orb-size": "30px",
      left: "100px",
      bottom: "22px",
      [WIDE_ONBOARDING]: {
        "--orb-size": "46px",
        left: "auto",
        right: "56px",
        bottom: "34px",
      },
    },
    artCaption: {
      display: "none",
      // In the base, where it does nothing while hidden, so it reuses a class other pages ship.
      gap: "1.5",
      [WIDE_ONBOARDING]: {
        display: "grid",
        position: "absolute",
        left: "9",
        right: "9",
        bottom: "9",
      },
      ...stepEnterAnimation("slideUp"),
    },
    artStepCount: {
      textStyle: "label.md",
      color: "text.secondary",
    },
    artStepTitle: {
      textStyle: "heading.xl",
      color: "text.primary",
      maxWidth: "14ch",
    },
    artPicture: {
      position: "relative",
      display: "block",
      width: "min(280px, 100%)",
      marginLeft: "auto",
      rotate: "-2deg",
      [NARROW_PHONE]: {
        width: "280px",
        marginInline: "auto",
      },
      [WIDE_ONBOARDING]: {
        position: "absolute",
        left: "50%",
        top: "40%",
        translate: "-50% -50%",
        width: "340px",
        marginLeft: "0",
      },
      ...stepEnterAnimation("slideUp"),
    },
    inner: {
      width: "100%",
      maxWidth: "760px",
      display: "flex",
      flexDirection: "column",
      gap: "5",
    },
    progressCard: {
      py: "3.5",
      px: "4",
      marginBlock: "1 2",
    },
    alert: {
      display: "flex",
      alignItems: "flex-start",
      gap: "2",
      padding: "3",
      borderRadius: "xl",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "status.danger.border",
      backgroundColor: "status.danger.bg",
      color: "status.danger.text",
      textStyle: "body.sm",
    },
    card: {
      display: "flex",
      flexDirection: "column",
      gap: "5",
      padding: { base: "5", md: "9" },
    },
    stepStage: {
      display: "flex",
      flexDirection: "column",
      gap: "5",
      ...stepEnterAnimation("sheetUp"),
    },
  },
});
