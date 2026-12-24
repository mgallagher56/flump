import { IMPORT_ACCOUNTS } from "@flump/copy/importReview";
import { isRowSaved, toggleRows } from "@flump/finance-engine/imports";
import type { ImportChoices, PreviewAccount, PreviewRow } from "@flump/finance-engine/imports";
import { Card, Checkbox } from "@repo/ui";
import { useId } from "react";
import type { FC } from "react";
import { formatMonth } from "~/features/snapshot/snapshotModel";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { FLAGGED_HELP, replaceLabel } from "../../importCopy";
import { flaggedList, heading, note } from "./FlaggedBalances.styles";

export interface FlaggedBalancesProps {
  accounts: ReadonlyArray<PreviewAccount>;
  rows: ReadonlyArray<PreviewRow>;
  choices: ImportChoices;
  onChoices: (choices: ImportChoices) => void;
  disabled?: boolean;
}

/** The rows that would replace a balance already saved in Flump, each unticked until chosen. */
export const FlaggedBalances: FC<FlaggedBalancesProps> = ({
  accounts,
  rows,
  choices,
  onChoices,
  disabled = false,
}) => {
  const { formatCurrency } = useFormatCurrency();
  const headingId = useId();
  const flagged = rows.filter((r) => r.needsTick);
  if (flagged.length === 0) {
    return null;
  }
  const names = new Map(accounts.map((a) => [a.ref, a.name]));
  const ticked = flagged.filter((r) => isRowSaved(r, choices)).length;
  const allTicked = ticked === flagged.length;
  const toggle = (keys: Array<string>, checked: boolean) =>
    onChoices(toggleRows(rows, choices, keys, checked));
  return (
    <Card
      grain="standard"
      as="section"
      aria-labelledby={headingId}
      data-testid="import-flagged"
      id="import-flagged"
      padding="md"
    >
      <h2 className={heading()} id={headingId}>
        {IMPORT_ACCOUNTS.flaggedHeading}
      </h2>
      <p className={note()}>{FLAGGED_HELP}</p>
      {flagged.length > 1 ? (
        <Checkbox
          checked={allTicked}
          data-testid="import-tick-flagged"
          disabled={disabled}
          id="import-tick-flagged"
          indeterminate={ticked > 0 && !allTicked}
          label={IMPORT_ACCOUNTS.flaggedTickAll}
          onChange={() =>
            toggle(
              flagged.map((r) => r.key),
              !allTicked,
            )
          }
        />
      ) : null}
      <ul className={flaggedList()}>
        {flagged.map((r) => (
          <li key={r.key}>
            <Checkbox
              checked={isRowSaved(r, choices)}
              data-testid={`import-tick-${r.key}`}
              disabled={disabled}
              hint={`${formatMonth(r.month)}, ${names.get(r.ref) ?? r.ref}: ${formatCurrency(r.value)} in the import`}
              id={`import-tick-${r.key}`}
              label={replaceLabel(r, r.prior === null ? null : formatCurrency(r.prior))}
              onChange={(e) => toggle([r.key], e.target.checked)}
            />
          </li>
        ))}
      </ul>
    </Card>
  );
};
