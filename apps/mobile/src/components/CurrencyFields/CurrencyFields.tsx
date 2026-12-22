import {
  moneyIn,
  rateHint,
  rateLabel,
  rateNews,
  SPLIT_COST_FORM as COPY,
  splitCurrencyOptions,
} from "@flump/copy/splitCosts";
import { useEffect } from "react";
import { AccessibilityInfo } from "react-native";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { FormField } from "../FormField/FormField";
import { OptionList } from "../OptionList/OptionList";
import { PercentInput } from "../PercentInput/PercentInput";
import { SelectField } from "../SelectField/SelectField";
import type { Price } from "./usePrice";

export interface CurrencyFieldsProps {
  price: Price;
  /** Holds an error line back until the form has been sent. */
  shown: (line: string | undefined) => string | undefined;
  /** Whose bank statement the charged amount is on. */
  chargedHint: string;
  /** The form's; the fields are `<testID>-currency`, `-rate-choice`, `-rate` and `-charged`. */
  testID: string;
}

const RATE_CHOICES = [
  { value: "rate", label: COPY.byRate },
  { value: "charged", label: COPY.byCharged },
] as const;

/**
 * The currency an amount was asked in. In another than the person's own it also asks for the rate,
 * or for what the bank charged. A rate that fills itself in says where it came from, under the box
 * and aloud.
 */
export function CurrencyFields({ price, shown, chargedHint, testID }: CurrencyFieldsProps) {
  const { ownCurrency, currency, converted, lines } = price;
  const news =
    price.abroad && price.byRate ? rateNews(price.offered, rateLabel(currency, ownCurrency)) : "";
  useEffect(() => {
    if (news) {
      AccessibilityInfo.announceForAccessibility(news);
    }
  }, [news]);
  return (
    <>
      <FormField label={COPY.currency}>
        <SelectField
          label={COPY.currency}
          options={splitCurrencyOptions(currency)}
          value={currency}
          onChange={price.pickCurrency}
          testID={`${testID}-currency`}
        />
      </FormField>
      {price.abroad ? (
        <OptionList
          label={COPY.rateChoice}
          options={RATE_CHOICES}
          value={price.byRate ? "rate" : "charged"}
          onChange={(value) => price.setByRate(value === "rate")}
          testID={`${testID}-rate-choice`}
        />
      ) : null}
      {price.abroad && price.byRate ? (
        <FormField
          label={rateLabel(currency, ownCurrency)}
          hint={rateHint(
            price.offered,
            converted === null ? null : moneyIn(ownCurrency)(converted),
          )}
          error={shown(lines.rate)}
        >
          <PercentInput
            value={price.offered.rate}
            onValueChange={price.typeRate}
            decimals={6}
            keepTextWhileFocused
            suffix={null}
            accessibilityLabel={rateLabel(currency, ownCurrency)}
            testID={`${testID}-rate`}
          />
        </FormField>
      ) : null}
      {price.abroad && !price.byRate ? (
        <FormField label={COPY.charged} hint={chargedHint} error={shown(lines.charged)}>
          <CurrencyInput
            value={price.charged}
            onValueChange={price.setCharged}
            currency={ownCurrency}
            accessibilityLabel={COPY.charged}
            testID={`${testID}-charged`}
          />
        </FormField>
      ) : null}
    </>
  );
}
