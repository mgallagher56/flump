import { css } from "@repo/ui/styled-system/css";

/** The phone, its caption and the choice of screen under it, centred in whatever column holds it. */
export const figure = css({
  margin: 0,
  display: "grid",
  justifyItems: "center",
  gap: "4",
  width: "full",
});

/** The whole screen, and what is watched to know the phone is in view. The camera stays over it. */
export const stage = css({ position: "absolute", inset: 0, isolation: "isolate" });

/**
 * Every screen lies in the same place. The one being shown fades in on top of the one before it,
 * which stays put underneath until the fade is over, so the phone is never see-through.
 */
export const screen = css({
  position: "absolute",
  inset: 0,
  opacity: 0,
  _motionSafe: {
    transitionProperty: "opacity",
    transitionTimingFunction: "marketing.calm",
    "&:not([data-current])": { transitionDelay: "marketing.disclosure" },
    "&[data-current]": { transitionDuration: "marketing.disclosure" },
  },
  "& > img": { width: "100%", height: "100%", objectFit: "cover" },
  "&[data-current]": { zIndex: 1, opacity: 1 },
});

export const controls = css({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  justifyContent: "center",
  gap: "2",
});

/** With reduced motion nothing plays by itself, so there is nothing to pause. */
export const playButton = css({ _motionReduce: { display: "none" } });

export const caption = css({ textStyle: "body.sm", color: "text.secondary", textAlign: "center" });
