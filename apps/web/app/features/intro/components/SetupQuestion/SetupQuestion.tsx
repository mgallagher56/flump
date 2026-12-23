import type { SetupPickKey } from "@flump/api-contract";
import { SETUP_PICK_LABELS } from "@flump/copy/onboarding";
import { Icon, IconTile } from "@repo/ui";
import { Check } from "lucide-react";
import type { FC } from "react";
import { SETUP_PICK_TILE } from "../../introVisuals";
import { setupQuestionRecipe } from "./SetupQuestion.styles";

export interface SetupQuestionProps {
  /** The answers offered to this person (`openSetupPicks`). */
  offered: ReadonlyArray<SetupPickKey>;
  picks: ReadonlyArray<SetupPickKey>;
  onChange: (picks: Array<SetupPickKey>) => void;
  /** The id of the heading that asks the question. */
  labelledBy: string;
  disabled?: boolean;
}

/** "What would you like Flump to help with?": any number of answers, or none. */
export const SetupQuestion: FC<SetupQuestionProps> = ({
  offered,
  picks,
  onChange,
  labelledBy,
  disabled = false,
}) => {
  const classes = setupQuestionRecipe();
  return (
    <fieldset aria-labelledby={labelledBy} className={classes.root} disabled={disabled}>
      {offered.map((key) => {
        const tile = SETUP_PICK_TILE[key];
        const id = `setup-pick-${key}`;
        return (
          <label className={classes.pick} htmlFor={id} key={key}>
            <input
              checked={picks.includes(key)}
              className={classes.input}
              data-testid={id}
              id={id}
              onChange={(event) =>
                onChange(
                  event.target.checked ? [...picks, key] : picks.filter((pick) => pick !== key),
                )
              }
              type="checkbox"
            />
            <IconTile domain={tile.domain} icon={tile.icon} size={32} />
            <span className={classes.label}>{SETUP_PICK_LABELS[key]}</span>
            <span aria-hidden="true" className={classes.box}>
              <Icon icon={Check} size="sm" />
            </span>
          </label>
        );
      })}
    </fieldset>
  );
};
