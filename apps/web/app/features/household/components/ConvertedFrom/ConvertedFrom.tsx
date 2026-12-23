import type { HouseholdOriginalAmount } from "@flump/api-contract";
import { CONVERTED_FROM } from "@flump/copy/household";
import { Money } from "@repo/ui";
import type { MoneyProps } from "@repo/ui";
import type { FC } from "react";
import { convertedFrom } from "./ConvertedFrom.styles";

export interface ConvertedFromProps {
  /** The balance as its owner keeps it; nothing shows when it was not converted. */
  original: HouseholdOriginalAmount | null;
  fractionDigits: MoneyProps["fractionDigits"];
}

/** Under a converted balance: the amount and currency its owner keeps it in. */
export const ConvertedFrom: FC<ConvertedFromProps> = ({ original, fractionDigits }) =>
  original === null ? null : (
    <span className={convertedFrom()}>
      {CONVERTED_FROM}{" "}
      <Money
        currency={original.currency}
        fractionDigits={fractionDigits}
        size="sm"
        value={original.amount}
      />
    </span>
  );
