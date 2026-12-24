import type { HouseholdViewAccount } from "@flump/api-contract";
import { ShieldCheck } from "@flump/icons/web";
import { Card, Money, PageSection } from "@repo/ui";
import type { FC } from "react";
import { ConvertedFrom } from "../ConvertedFrom/ConvertedFrom";
import {
  pensionAmounts,
  pensionBalance,
  pensionColumn,
  pensionColumnTitle,
  pensionList,
  pensionName,
  pensionNote,
  pensionRow,
  pensionsGrid,
  pensionSubtotal,
  pensionSubtotalLabel,
} from "./HouseholdPensionsSideBySide.styles";

export interface HouseholdPensionsSideBySideProps {
  pensions: ReadonlyArray<HouseholdViewAccount>;
  otherName: string | null;
}

const sumBalances = (items: ReadonlyArray<HouseholdViewAccount>): number =>
  Math.round(items.reduce((acc, item) => acc + item.wholeBalance, 0) * 100) / 100;

/**
 * Shared pensions shown side by side, per person, never merged (E34 C4). Only renders a person's
 * column when they have shared at least one pension, so nothing hints at unshared pensions (G3).
 */
export const HouseholdPensionsSideBySide: FC<HouseholdPensionsSideBySideProps> = ({
  pensions,
  otherName,
}) => {
  const yours = pensions.filter((p) => p.addedBy === "you");
  const theirs = pensions.filter((p) => p.addedBy === "other");

  if (yours.length === 0 && theirs.length === 0) {
    return null;
  }

  const otherHeading = otherName ? `${otherName}'s pensions` : "The other person's pensions";
  const otherSubtotalLabel = otherName
    ? `${otherName}'s shared pensions`
    : "The other person's shared pensions";

  return (
    <PageSection
      description="Pensions are individual. They are shown per person and never merged."
      icon={ShieldCheck}
      id="household-pensions"
      title="Shared pensions"
      tone="neutral"
    >
      <div className={pensionsGrid()} data-testid="household-pensions-side-by-side">
        {yours.length > 0 ? (
          <Card className={pensionColumn()} grain="standard">
            <h3 className={pensionColumnTitle()}>Your pensions</h3>
            <ul aria-label="Your shared pensions" className={pensionList()}>
              {yours.map((pension, index) => (
                <li
                  className={pensionRow()}
                  key={pension.accountId ?? `you-${pension.name}-${index}`}
                >
                  <p className={pensionName()}>{pension.name}</p>
                  <div className={pensionAmounts()}>
                    <Money
                      className={pensionBalance()}
                      fractionDigits={0}
                      size="sm"
                      value={pension.wholeBalance}
                    />
                    <ConvertedFrom fractionDigits={0} original={pension.original} />
                  </div>
                </li>
              ))}
            </ul>
            <div className={pensionSubtotal()}>
              <span className={pensionSubtotalLabel()}>Your shared pensions</span>
              <Money
                className={pensionBalance()}
                fractionDigits={0}
                size="sm"
                value={sumBalances(yours)}
              />
            </div>
          </Card>
        ) : null}

        {theirs.length > 0 ? (
          <Card className={pensionColumn()} grain="standard">
            <h3 className={pensionColumnTitle()}>{otherHeading}</h3>
            <ul aria-label={otherHeading} className={pensionList()}>
              {theirs.map((pension, index) => (
                <li className={pensionRow()} key={`other-${pension.name}-${index}`}>
                  <p className={pensionName()}>{pension.name}</p>
                  <div className={pensionAmounts()}>
                    <Money
                      className={pensionBalance()}
                      fractionDigits={0}
                      size="sm"
                      value={pension.wholeBalance}
                    />
                    <ConvertedFrom fractionDigits={0} original={pension.original} />
                  </div>
                </li>
              ))}
            </ul>
            <div className={pensionSubtotal()}>
              <span className={pensionSubtotalLabel()}>{otherSubtotalLabel}</span>
              <Money
                className={pensionBalance()}
                fractionDigits={0}
                size="sm"
                value={sumBalances(theirs)}
              />
            </div>
          </Card>
        ) : null}
      </div>
      <p className={pensionNote()}>
        Each person&apos;s pension is taxed and accessed separately in retirement.
      </p>
    </PageSection>
  );
};
