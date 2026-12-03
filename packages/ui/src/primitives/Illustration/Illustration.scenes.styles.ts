import { css, cva } from "../../../styled-system/css";

// The flat scenes' styles, apart from the document pictures' (`Illustration.styles.ts`), so a page that
// shows only document pictures never loads them.
export const illustrationRecipe = cva({
  base: {
    display: "block",
    width: "100%",
    height: "auto",
    flexShrink: 0,
    '& [data-scene-part="sun"]': {
      transformBox: "view-box",
    },
    '& [data-scene-part="sprout"]': {
      transformOrigin: "168px 58px",
      transformBox: "view-box",
    },
    // E17 Demo 7: scene settling once on first view
    "&[data-scene-settle]": {
      '& [data-scene-part="sun"]': {
        _motionSafe: {
          animationName: "sceneRise",
          animationDuration: "scene",
          animationTimingFunction: "settle",
          animationFillMode: "both",
        },
        _motionReduce: {
          animation: "none",
        },
      },
      '& [data-scene-part="sprout"]': {
        _motionSafe: {
          animationName: "sceneGrow",
          animationDuration: "scene",
          animationTimingFunction: "settle",
          animationFillMode: "both",
        },
        _motionReduce: {
          animation: "none",
        },
      },
    },
  },
  variants: {
    size: {
      sm: { maxWidth: "140px" },
      md: { maxWidth: "200px" },
      lg: { maxWidth: "260px" },
      // 20rem (320px): a marketing spot scene, about 2.3 times the `sm` scene it replaced.
      xl: { maxWidth: "xs" },
    },
  },
  defaultVariants: { size: "md" },
});

/**
 * Decorative scene colours. Semantic tokens only: the mint ground, apricot, sage and the teal family
 * (teal in light, mint in dark). Midnight and Mint: no cream ground and no charcoal shapes in light,
 * so the solid shapes use primary (the teal), not primary.solid (the charcoal button fill).
 */
export const sceneClasses = {
  // In dark the sunken step is darker than a card, so the ground read as a hole; a shade lighter
  // than the card reads as ground on any surface (R2-8).
  ground: css({
    fill: { base: "surface.sunken", _dark: "surface.subtle", _systemDark: "surface.subtle" },
  }),
  // The apricot sun is the brightest shape in a scene, so it is muted to a tint: about half
  // strength in light and under a third in dark. A quarter read as a loud brown disc on the
  // canvas (R2-8), but 0.15 all but vanished on a dark card (1.35:1, the halo 1.12:1); 0.3 gives
  // the disc about 1.9:1 and the halo 1.25:1 on the card and the canvas (P77).
  // fill-opacity, not opacity, so the halo's own opacity attribute still applies on top.
  apricot: css({
    fill: "chart.debt",
    fillOpacity: { base: "0.5", _dark: "0.3", _systemDark: "0.3" },
  }),
  sage: css({ fill: "chart.wealth" }),
  // A soft backdrop shape: the pale teal tint, not primary.border (now a 3:1 edge colour).
  tealSoft: css({ fill: "primary.subtle" }),
  teal: css({ fill: "primary" }),
  leaf: css({ fill: "primary" }),
  paper: css({ fill: "surface.card" }),
  accent: css({ fill: "accent" }),
  dots: css({
    stroke: "text.muted",
    fill: "none",
    strokeWidth: "3",
    strokeLinecap: "round",
    strokeDasharray: "1 9",
  }),
  stem: css({
    stroke: "chart.wealth",
    fill: "none",
    strokeWidth: "4",
    strokeLinecap: "round",
  }),
  pole: css({
    stroke: "primary",
    fill: "none",
    strokeWidth: "5",
    strokeLinecap: "round",
  }),
  tick: css({
    stroke: "primary.foreground",
    fill: "none",
    strokeWidth: "4.5",
    strokeLinecap: "round",
    strokeLinejoin: "round",
  }),
};
