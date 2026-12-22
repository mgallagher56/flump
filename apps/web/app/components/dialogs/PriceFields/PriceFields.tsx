import {
  moneyIn,
  rateHint,
  rateLabel,
  rateNews,
  SPLIT_COST_FORM as COPY,
  splitCurrencyOptions,
} from "@flump/copy/splitCosts";
import { currencySymbol } from "@flump/format";
import {
  controlProps,
  CurrencyInput,
  DecimalInput,
  FormField,
  SegmentedControl,
  Select,
  VisuallyHidden,
} from "@repo/ui";
import type { FC, RefObject } from "react";
import { fieldPair } from "./PriceFields.styles";
import type { Price } from "./usePrice";

export interface PriceFieldsProps {
  /** Starts each field's id: "split-cost" gives "split-cost-amount". */
  idPrefix: string;
  price: Price;
  /** Holds an error line back until the form has been sent (`useFormCheck`). */
  shown: (line: string | undefined) => string | undefined;
  amountRef?: RefObject<HTMLInputElement | null>;
  amountHint?: string;
  /** Whose bank statement the charged amount is on. */
  chargedHint: string;
}

/**
 * An amount and its currency. In another currency it also asks for the rate, or for what the bank
 * charged. A rate that fills itself in says where it came from, under the box and aloud.
 */
export const PriceFields: FC<PriceFieldsProps> = ({
  idPrefix,
  price,
  shown,
  amountRef,
  amountHint,
  chargedHint,
}) => {
  const { ownCurrency, currency, converted, lines } = price;
  return (
    <>
      <div className={fieldPair()}>
        <FormField
          error={shown(lines.asked)}
          hint={amountHint}
          id={`${idPrefix}-amount`}
          label={COPY.amount}
          required={!price.optional}
        >
          {(field) => (
            <CurrencyInput
              {...controlProps(field)}
              ref={amountRef}
              prefix={currencySymbol(currency)}
              value={price.asked}
              onValueChange={price.setAsked}
            />
          )}
        </FormField>
        <FormField id={`${idPrefix}-currency`} label={COPY.currency}>
          {(field) => (
            <Select
              {...controlProps(field)}
              options={splitCurrencyOptions(currency)}
              value={currency}
              onChange={(e) => price.pickCurrency(e.target.value)}
            />
          )}
        </FormField>
      </div>
      {price.abroad ? (
        <>
          <SegmentedControl
            legend={COPY.rateChoice}
            options={[
              { value: "rate", label: COPY.byRate },
              { value: "charged", label: COPY.byCharged },
            ]}
            value={price.byRate ? "rate" : "charged"}
            onValueChange={(value) => price.setByRate(value === "rate")}
          />
          {price.byRate ? (
            <FormField
              error={shown(lines.rate)}
              hint={rateHint(
                price.offered,
                converted === null ? null : moneyIn(ownCurrency)(converted),
              )}
              id={`${idPrefix}-rate`}
              label={rateLabel(currency, ownCurrency)}
              required={!price.optional}
            >
              {(field) => (
                <DecimalInput
                  {...controlProps(field)}
                  decimals={6}
                  value={price.offered.rate}
                  onBlur={price.leaveRateBox}
                  onFocus={price.enterRateBox}
                  onValueChange={price.typeRate}
                />
              )}
            </FormField>
          ) : (
            <FormField
              error={shown(lines.charged)}
              hint={chargedHint}
              id={`${idPrefix}-charged`}
              label={COPY.charged}
              required={!price.optional}
            >
              {(field) => (
                <CurrencyInput
                  {...controlProps(field)}
                  prefix={currencySymbol(ownCurrency)}
                  value={price.charged}
                  onValueChange={price.setCharged}
                />
              )}
            </FormField>
          )}
        </>
      ) : null}
      <VisuallyHidden aria-live="polite">
        {price.abroad && price.byRate
          ? rateNews(price.offered, rateLabel(currency, ownCurrency))
          : null}
      </VisuallyHidden>
    </>
  );
};
