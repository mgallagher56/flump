import { FEATURE_NAME } from "@flump/api-contract";
import type { AdminFeatureDto, FeatureState } from "@flump/api-contract";
import { ConfirmDialog } from "@repo/ui";
import type { FC } from "react";
import { countAreas, missingSteps, nameAreas, STATE_LABEL, STEP_LABEL } from "../../rolloutAdmin";
import { changeDetails } from "./StateChangeDialog.styles";

export interface StateChangeDialogProps {
  /** The areas that would change: none already in the new state. */
  features: ReadonlyArray<AdminFeatureDto>;
  /** The state they would go to, or null while nothing is being asked. */
  to: FeatureState | null;
  onConfirm: (to: FeatureState) => void;
  onCancel: () => void;
}

const WHO_AFTER = { off: "nobody", testers: "only testers", on: "everyone" } as const;

/** What the change does to the people who use Flump, and the review steps not recorded. */
function detailsOf(features: ReadonlyArray<AdminFeatureDto>, to: FeatureState): Array<string> {
  const [first] = features;
  const single = features.length === 1 && first ? first : null;
  if (to === "on") {
    const who = `Everyone who uses Flump will be able to use ${nameAreas(features.map(({ key }) => key))}.`;
    if (single) {
      const missing = missingSteps(single.reviews);
      return missing.length > 0
        ? [who, `Not recorded yet: ${missing.map((step) => STEP_LABEL[step]).join("; ")}.`]
        : [who];
    }
    const unready = features.filter(({ reviews }) => missingSteps(reviews).length > 0);
    return unready.length > 0
      ? [who, `Review steps are not all recorded for ${countAreas(unready.length)}.`]
      : [who];
  }
  const losing = features.flatMap(({ key, state }) => (state === "on" ? [key] : []));
  const verb = losing.length === 1 ? "is" : "are";
  const them = losing.length === 1 ? "it" : "them";
  return [
    `${nameAreas(losing)} ${verb} on for everyone now. After this, ${WHO_AFTER[to]} can use ${them}.`,
  ];
}

/**
 * Asked before a change that reaches everyone: switching areas on, or taking them away. It names
 * the areas and, when switching on, the review steps not recorded. The review gate is advisory, so
 * the change can still go ahead.
 */
export const StateChangeDialog: FC<StateChangeDialogProps> = ({
  features,
  to,
  onConfirm,
  onCancel,
}) => {
  if (to === null || features.length === 0) {
    return null;
  }
  const [first] = features;
  const single = features.length === 1 && first;
  const what = single ? FEATURE_NAME[first.key] : countAreas(features.length);
  return (
    <ConfirmDialog
      open
      confirmLabel={`Set to ${STATE_LABEL[to]}`}
      description={
        <div className={changeDetails()}>
          {detailsOf(features, to).map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      }
      id="rollout-change"
      scope={single ? "single" : "bulk"}
      title={to === "on" ? `Switch ${what} on for everyone?` : `Set ${what} to ${STATE_LABEL[to]}?`}
      onConfirm={() => onConfirm(to)}
      onOpenChange={(open) => {
        if (!open) {
          onCancel();
        }
      }}
    />
  );
};
