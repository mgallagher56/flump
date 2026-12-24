import { TYPE_LABEL } from "@flump/copy/accounts";
import { HOUSEHOLD_CHECK_IN } from "@flump/copy/householdCheckIn";
import type { HouseholdCheckInOffer } from "@flump/finance-engine";
import { Button, controlProps, FormField, InlineAlert, Select, VisuallyHidden } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { checkInMoney } from "../../snapshotCopy";
import type { HouseholdMatchFailure } from "../../useHouseholdCheckIn";
import {
  matchedText,
  matchField,
  matchRoot,
  matchRow,
  sharedBalance,
} from "./HouseholdMatch.styles";

export interface HouseholdMatchProps {
  accountId: string;
  accountName: string;
  /** Null once nothing is left to match: then only a failed save has anything to say. */
  offer: HouseholdCheckInOffer | null;
  /** Puts the shared balance in the step's field. It is saved only when the person saves it. */
  onUse: (balance: number) => void;
  /** Resolves true once the match is saved. */
  onMatch: (ref: string | null) => Promise<boolean>;
  /** This account's match is being saved. */
  saving?: boolean;
  /** A match is being saved, this one or another: they are saved one at a time. */
  waiting?: boolean;
  failure?: HouseholdMatchFailure | null;
}

/** The Select's value for "Not matched": a reference is never empty. */
const NONE = "";

/** The control pressed goes, so the focus moves to the one that takes its place. */
const focusNext = (id: string) => setTimeout(() => document.getElementById(id)?.focus(), 0);

/**
 * A joint account's part of the shared check-in (E34 C5): the balance the other person's record of
 * the same account holds this month, to use or ignore, and the person's own match to that account.
 * With no balance there is no offer, and nothing says so (G4).
 */
export const HouseholdMatch: FC<HouseholdMatchProps> = ({
  accountId,
  accountName,
  offer,
  onUse,
  onMatch,
  saving = false,
  waiting = saving,
  failure = null,
}) => {
  /** What the open choice is on, or null while it is closed. */
  const [chosen, setChosen] = useState<string | null>(null);
  const openId = `checkin-match-open-${accountId}`;
  const selectId = `checkin-match-${accountId}`;
  const save = async () => {
    if (await onMatch(chosen === NONE ? null : chosen)) {
      setChosen(null);
      focusNext(openId);
    }
  };

  if (!offer) {
    return failure ? (
      <InlineAlert tone="danger">{HOUSEHOLD_CHECK_IN.nothingToMatch}</InlineAlert>
    ) : null;
  }
  const { choices, matched, balance } = offer;

  return (
    <div className={matchRoot()} id={`checkin-household-${accountId}`}>
      {balance !== null ? (
        <Button
          className={sharedBalance()}
          id={`checkin-use-shared-${accountId}`}
          onClick={() => onUse(balance)}
          size="sm"
          type="button"
          variant="secondary"
        >
          {HOUSEHOLD_CHECK_IN.takeBalance(checkInMoney(balance))}
          <VisuallyHidden>{`, ${accountName}`}</VisuallyHidden>
        </Button>
      ) : null}
      {chosen !== null ? (
        <div className={matchField()}>
          <FormField hint={HOUSEHOLD_CHECK_IN.hint} id={selectId} label={HOUSEHOLD_CHECK_IN.label}>
            {(field) => (
              <Select
                {...controlProps(field)}
                data-testid={selectId}
                onChange={(event) => setChosen(event.target.value)}
                options={[
                  { value: NONE, label: HOUSEHOLD_CHECK_IN.none },
                  ...choices.map((c) => ({
                    value: c.ref,
                    label: `${c.name}, ${(TYPE_LABEL[c.type] ?? c.type).toLowerCase()}`,
                  })),
                ]}
                value={chosen}
              />
            )}
          </FormField>
          <Button
            disabled={waiting && !saving}
            id={`checkin-match-save-${accountId}`}
            onClick={() => void save()}
            pending={saving}
            size="sm"
            type="button"
            variant="secondary"
          >
            {HOUSEHOLD_CHECK_IN.save}
            <VisuallyHidden>{`, ${accountName}`}</VisuallyHidden>
          </Button>
        </div>
      ) : (
        <div className={matchRow()}>
          {matched ? (
            <p className={matchedText()}>{HOUSEHOLD_CHECK_IN.matchedTo(matched.name)}</p>
          ) : null}
          <Button
            id={openId}
            onClick={() => {
              setChosen(matched?.ref ?? NONE);
              focusNext(selectId);
            }}
            size="sm"
            type="button"
            variant="ghost"
          >
            {matched ? HOUSEHOLD_CHECK_IN.changeMatch : HOUSEHOLD_CHECK_IN.match}
            <VisuallyHidden>{`, ${accountName}`}</VisuallyHidden>
          </Button>
        </div>
      )}
      {failure ? <InlineAlert tone="danger">{HOUSEHOLD_CHECK_IN[failure]}</InlineAlert> : null}
    </div>
  );
};
