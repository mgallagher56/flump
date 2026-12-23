import { targetSummary } from "@flump/copy/breathingRoomTarget";
import { savedBreathingRoomTarget } from "@flump/finance-engine";
import type { Figure, MonthsOfCover } from "@flump/finance-engine";
import type { FC } from "react";
import { BreathingRoomTarget } from "../BreathingRoomTarget/BreathingRoomTarget";

export interface BreathingRoomTargetPartProps {
  /** What the closed section's summary says of the target, or the target itself. */
  part: "summary" | "section";
  /** The saved profile the target is read from. */
  profile: unknown;
  /** The page's own Breathing room figure. */
  figure: Figure<MonthsOfCover>;
  onSave: (change: { breathingRoomTargetMonths: number | null }) => Promise<void>;
}

/**
 * The person's own target as the Budget page draws it, read from the page's profile and figure.
 * The page fetches this file only when it shows the target, so its first load carries none of the
 * target's reading, words or sums (G11).
 */
export const BreathingRoomTargetPart: FC<BreathingRoomTargetPartProps> = ({
  part,
  profile,
  figure,
  onSave,
}) => {
  const months = savedBreathingRoomTarget(profile);
  if (part === "summary") {
    return months === null ? null : ` ${targetSummary(months)}`;
  }
  return (
    <BreathingRoomTarget
      basis={figure.status === "known" ? figure.value : null}
      months={months}
      onSave={(breathingRoomTargetMonths) => onSave({ breathingRoomTargetMonths })}
    />
  );
};
