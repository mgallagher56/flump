import { sva } from "@repo/ui/styled-system/css";

/**
 * The intro's example picture (design canvas "Flump intro for new users", 16 Dec 2026): a document
 * scene with its note under a drawn arrow, or a toast laid over its foot, or a cluster of stamps.
 * The arrow draws itself and the note pops in once, from the motion tokens; with reduced motion
 * the final frame shows, since the animation only runs under `_motionSafe`.
 */
export const introPictureRecipe = sva({
  slots: ["root", "scene", "tipRow", "arrow", "arrowPath", "note", "toast", "toastText", "tiles"],
  base: {
    root: {
      position: "relative",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      width: "100%",
      maxWidth: "md",
      marginInline: "auto",
    },
    scene: { width: "100%", display: "flex", justifyContent: "center" },
    // The note sits under the scene's foot, the arrow rising into the scene to point at its total.
    tipRow: {
      display: "flex",
      flexDirection: "column",
      alignItems: "flex-end",
      alignSelf: "stretch",
      // Pulls the arrow up over the foot of the picture, as drawn.
      marginTop: "-8",
      paddingInlineEnd: { base: "4", sm: "8" },
    },
    arrow: {
      width: "10",
      height: "10",
      marginInlineEnd: { base: "16", sm: "20" },
      overflow: "visible",
      color: "primary",
      flex: "none",
    },
    arrowPath: {
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "2.5",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      // `tick` runs the dash offset from 24 to 0; the path is measured as 24 long (pathLength).
      strokeDasharray: "24",
      _motionSafe: {
        animationName: "tick",
        animationDuration: "draw",
        animationTimingFunction: "settle",
        animationFillMode: "both",
        animationDelay: "slow",
      },
    },
    note: {
      maxWidth: "52",
      marginTop: "1",
      paddingBlock: "2.5",
      paddingInline: "3.5",
      borderRadius: "lg",
      backgroundColor: "surface.contrast",
      color: "text.onContrast",
      textStyle: "label.md",
      boxShadow: "raised",
      _motionSafe: {
        animationName: "scaleIn",
        animationDuration: "slow",
        animationTimingFunction: "settle",
        animationFillMode: "both",
        animationDelay: "scene",
      },
    },
    toast: {
      display: "flex",
      alignItems: "center",
      gap: "2.5",
      alignSelf: "stretch",
      marginTop: "-6",
      marginInline: { base: "2", sm: "8" },
      paddingBlock: "2.5",
      paddingInline: "3.5",
      borderRadius: "lg",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "border.subtle",
      backgroundColor: "surface.overlay",
      color: "text.primary",
      boxShadow: "raised",
      position: "relative",
      _motionSafe: {
        animationName: "slideUp",
        animationDuration: "slow",
        animationTimingFunction: "settle",
        animationFillMode: "both",
        animationDelay: "draw",
      },
    },
    toastText: { textStyle: "label.md", color: "text.primary" },
    tiles: {
      display: "grid",
      gridTemplateColumns: "repeat(2, auto)",
      gap: "4",
      justifyContent: "center",
      paddingBlock: "8",
      "& [data-size]": { transform: "scale(2)", margin: "5" },
    },
  },
});
