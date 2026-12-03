import type { CSSProperties, FC } from "react";

/** The four orb images (`apps/marketing/scripts/generate-app-orbs.ts`): sky and teal, violet and rose. */
export type OrbTone = "teal" | "sky" | "violet" | "rose";

export type OrbEmphasis = "full" | "quiet" | "still";

export interface OrbImageProps {
  tone: OrbTone;
  /** Width and height in px. Omit to fill the slot its parent sizes. */
  size?: number;
  /** `full` (default), `quiet` (60%, never moves) or `still` (85%, the error card, never moves). */
  emphasis?: OrbEmphasis;
  className?: string;
  /** The slot it fills in an `OrbGroup` ("1" to "4"). */
  "data-orb"?: string;
}

/**
 * One decorative orb, the marketing orb as an image (no three.js in the app). Always hidden from
 * assistive technology and never focusable. It does not move by itself: `OrbGroup` drifts its
 * header orbs, and a quiet or still orb never moves.
 */
export const OrbImage: FC<OrbImageProps> = ({
  tone,
  size,
  emphasis = "full",
  className,
  "data-orb": slot,
}) => {
  // The images come from orbs.css by tone; only a given size is set here.
  const style = size === undefined ? undefined : ({ "--orb-size": `${size}px` } as CSSProperties);
  return (
    <span
      aria-hidden="true"
      className={className}
      data-orb={slot}
      data-orb-emphasis={emphasis}
      data-orb-tone={tone}
      style={style}
    />
  );
};

export default OrbImage;
