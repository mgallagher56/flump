import type { PickedLine } from "@flump/finance-engine/plans";
import { Checkbox, InlineAlert } from "@repo/ui";
import type { FC } from "react";
import { lineKey, planFieldId } from "../../planDrafts";
import { choicesLegend, lineChoices } from "./PlanLineChoices.styles";

export interface PlanLineChoicesProps {
  legend: string;
  offered: ReadonlyArray<PickedLine>;
  picked: ReadonlyArray<PickedLine>;
  error?: string | undefined;
  onPick: (lines: ReadonlyArray<PickedLine>) => void;
}

export const PlanLineChoices: FC<PlanLineChoicesProps> = ({
  legend,
  offered,
  picked,
  error,
  onPick,
}) => {
  const isPicked = (line: PickedLine) =>
    picked.some(({ ref }) => lineKey(ref) === lineKey(line.ref));
  return (
    <fieldset
      aria-describedby={error ? "plan-change-lines-error" : undefined}
      className={lineChoices()}
    >
      <legend className={choicesLegend()}>{legend}</legend>
      {offered.map((line, index) => (
        <Checkbox
          checked={isPicked(line)}
          id={index === 0 ? planFieldId("line") : `${planFieldId("line")}-${index}`}
          key={lineKey(line.ref)}
          label={line.name}
          onChange={(event) =>
            onPick(
              offered.filter((other) => (other === line ? event.target.checked : isPicked(other))),
            )
          }
        />
      ))}
      {error ? (
        <InlineAlert id="plan-change-lines-error" tone="danger">
          {error}
        </InlineAlert>
      ) : null}
    </fieldset>
  );
};
