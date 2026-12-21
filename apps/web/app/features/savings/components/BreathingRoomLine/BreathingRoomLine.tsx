import type { FC } from "react";
import { Link } from "react-router";
import { BREATHING_ROOM_LABEL, breathingRoomPhrase } from "~/utils/breathingRoom";
import { breathingRoomLine } from "./BreathingRoomLine.styles";

/** Budget's "How long your money lasts" section, which owns breathing room (owner answer 2C). */
export const BREATHING_ROOM_HREF = "/app/budget#breathing-room";
export const BREATHING_ROOM_LINK_TEXT = "See how long your money lasts";

export interface BreathingRoomLineProps {
  /**
   * Breathing room in months: the engine's `monthsOfCover` from the page's picture, worked out with
   * the person's saved breathing room choices, as Budget shows it. Null hides the line.
   */
  months: number | null;
}

/**
 * One quiet line under the Savings figures: breathing room, as Budget words it, and a link to
 * Budget's section where it is worked out and its choices are changed (owner answer 2C, 21 Dec
 * 2026). Savings shows the figure; Budget owns it. Nothing shows while the figure is unknown.
 */
export const BreathingRoomLine: FC<BreathingRoomLineProps> = ({ months }) => {
  if (months === null || !Number.isFinite(months)) {
    return null;
  }
  const slots = breathingRoomLine();
  return (
    <p className={slots.root} data-testid="savings-breathing-room" id="savings-breathing-room">
      {BREATHING_ROOM_LABEL}:{" "}
      <span className={slots.figure} data-figure="monthsOfCover">
        {breathingRoomPhrase(months)}
      </span>
      .{" "}
      <Link className={slots.link} id="savings-breathing-room-link" to={BREATHING_ROOM_HREF}>
        {BREATHING_ROOM_LINK_TEXT}
      </Link>
    </p>
  );
};
