import { css } from "@repo/ui/styled-system/css";

/**
 * The phone's outer box: up to 280px wide, sized by its width, with every part measured in
 * container units so the phone keeps its proportions at any width. The keys stand just proud of
 * its right edge, as on a Pixel.
 */
export const frame = css({
  position: "relative",
  width: "min(100%, 280px)",
  containerType: "inline-size",
});

/**
 * The glass round the screen in the aluminium frame: a 3.6% bezel (a Pixel's is about 2.5mm on
 * 71mm), a lit inner line on the frame, and the long soft shadow of a phone held up.
 */
export const body = css({
  position: "relative",
  padding: "3.6cqw",
  borderRadius: "14cqw",
  backgroundColor: "device.body",
  boxShadow: "phone",
  outlineWidth: "1.1cqw",
  outlineStyle: "solid",
  outlineColor: "device.rim",
  outlineOffset: "-0.6cqw",
  _before: {
    content: '""',
    position: "absolute",
    inset: "0.5cqw",
    borderRadius: "13.5cqw",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "device.rimLight",
    pointerEvents: "none",
  },
});

/** The screen: 20:9 like a Pixel's 1080 by 2400, its corners following the body's. */
export const screen = css({
  position: "relative",
  aspectRatio: "9 / 20",
  borderRadius: "10.6cqw",
  overflow: "hidden",
  backgroundColor: "surface.canvas",
  "& > img": { width: "100%", height: "100%", objectFit: "cover" },
});

/** The punch-hole camera, centred over the status bar, with a faint glint in its lens. */
export const camera = css({
  position: "absolute",
  top: "6.2cqw",
  left: "50%",
  width: "3.8cqw",
  height: "3.8cqw",
  transform: "translateX(-50%)",
  borderRadius: "full",
  backgroundColor: "device.camera",
  boxShadow: "inset 0.6cqw -0.6cqw 0 0 {colors.device.lens}",
});

const key = {
  position: "absolute",
  right: "-0.9cqw",
  width: "1.4cqw",
  borderRadius: "0 0.8cqw 0.8cqw 0",
  backgroundColor: "device.button",
} as const;

/** The power key above the volume rocker on the right edge. */
export const keyPower = css({ ...key, top: "26%", height: "8%" });

export const keyVolume = css({ ...key, top: "38%", height: "15%" });
