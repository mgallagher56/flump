import type { HouseholdConversion } from "@flump/api-contract";
import { HOUSEHOLD_CURRENCY, householdConversionLine } from "@flump/copy/household";
import type { FC } from "react";
import { conversionNote } from "./HouseholdConversionNote.styles";

export interface HouseholdConversionNoteProps {
  /** From the answer the figures came in; nothing shows when nothing was converted. */
  conversion: HouseholdConversion | null;
  /** On net worth history: also says that every month uses the one rate. */
  history?: boolean;
}

/**
 * Under household figures that were converted from the other person's currency: that they are
 * approximate, the rate and the day it is for.
 */
export const HouseholdConversionNote: FC<HouseholdConversionNoteProps> = ({
  conversion,
  history = false,
}) =>
  conversion === null ? null : (
    <p
      className={conversionNote()}
      data-testid="household-conversion-note"
      id="household-conversion-note"
    >
      {householdConversionLine(conversion)}
      {history ? ` ${HOUSEHOLD_CURRENCY.historyRate}` : null}
    </p>
  );
