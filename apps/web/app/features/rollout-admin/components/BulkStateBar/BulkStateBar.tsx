import type { AdminFeatureDto, FeatureState } from "@flump/api-contract";
import { Button, VisuallyHidden } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { changesForEveryone, countAreas, STATE_OPTIONS } from "../../rolloutAdmin";
import { StateChangeDialog } from "../StateChangeDialog/StateChangeDialog";
import { bulkActions, bulkBar, bulkCount, bulkLabel, bulkSummary } from "./BulkStateBar.styles";

export interface BulkStateBarProps {
  /** The ticked areas, including any the search or filter hides. */
  selected: ReadonlyArray<AdminFeatureDto>;
  /** How many of them the search or filter hides. */
  hiddenCount: number;
  /** Saves the areas not already in that state. */
  onSetState: (features: ReadonlyArray<AdminFeatureDto>, to: FeatureState) => void;
  onClear: () => void;
  pending?: boolean;
}

/**
 * Sets every ticked area to one state, or unticks them. A change that reaches everyone is confirmed first; any other saves at once.
 */
export const BulkStateBar: FC<BulkStateBarProps> = ({
  selected,
  hiddenCount,
  onSetState,
  onClear,
  pending = false,
}) => {
  const [asking, setAsking] = useState<FeatureState | null>(null);
  const changingTo = (to: FeatureState) => selected.filter(({ state }) => state !== to);

  const choose = (to: FeatureState) => {
    const changing = changingTo(to);
    if (changesForEveryone(changing, to)) {
      setAsking(to);
    } else {
      onSetState(changing, to);
    }
  };

  return (
    <fieldset aria-label="Change the selected areas" className={bulkBar()}>
      <div className={bulkCount()}>
        <p className={bulkSummary()}>
          {`${countAreas(selected.length)} selected`}
          {hiddenCount > 0 ? `, ${hiddenCount} not shown` : ""}
        </p>
        <Button disabled={pending} size="sm" type="button" variant="ghost" onClick={onClear}>
          Clear
          <VisuallyHidden> the selection</VisuallyHidden>
        </Button>
      </div>
      <div className={bulkActions()}>
        <span aria-hidden="true" className={bulkLabel()}>
          Set to
        </span>
        {STATE_OPTIONS.map(({ value, label }) => (
          <Button
            // Nothing to change when every ticked area is already there.
            disabled={!pending && changingTo(value).length === 0}
            key={value}
            pending={pending}
            size="sm"
            type="button"
            variant="outline"
            onClick={() => choose(value)}
          >
            <VisuallyHidden>Set the selected areas to </VisuallyHidden>
            {label}
          </Button>
        ))}
      </div>
      <StateChangeDialog
        features={asking ? changingTo(asking) : []}
        to={asking}
        onCancel={() => setAsking(null)}
        onConfirm={(to) => {
          setAsking(null);
          onSetState(changingTo(to), to);
        }}
      />
    </fieldset>
  );
};
