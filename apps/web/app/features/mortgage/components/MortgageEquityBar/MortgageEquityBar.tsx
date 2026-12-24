import { HOME_EQUITY, HOME_EQUITY_BAR, homeEquityBarValue } from "@flump/copy/homeEquity";
import type { HomeEquityParts } from "@flump/finance-engine";
import { Home } from "@flump/icons/web";
import { Card, Money, PageSection } from "@repo/ui";
import type { FC } from "react";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import {
  barAmount,
  barGap,
  barKey,
  barNote,
  barPart,
  barRow,
  barStack,
  barSwatch,
  barTrack,
  barWords,
} from "./MortgageEquityBar.styles";

export interface MortgageEquityBarProps {
  parts: HomeEquityParts;
  /** A buy to let: a property, not a home. */
  isProperty: boolean;
  /** The home is joint: its value is the person's share. */
  isShare: boolean;
  /** Whose share the amounts are, when the home or the mortgage is joint. */
  shareNote: string | null;
}

/** The home split into what is owed on it and the equity; the list under it is its key. */
export const MortgageEquityBar: FC<MortgageEquityBarProps> = ({
  parts: { home, owed, equity, owedFraction },
  isProperty,
  isShare,
  shareNote,
}) => {
  const { formatCurrency } = useFormatCurrency();
  const value = formatCurrency(home, { maximumFractionDigits: 0 });
  const rows = [
    { part: "owed", label: HOME_EQUITY_BAR.owed, amount: owed },
    { part: "equity", label: HOME_EQUITY.label, amount: equity },
  ] as const;
  return (
    <PageSection
      description={HOME_EQUITY_BAR.description}
      domain="mortgage"
      icon={Home}
      id="mortgage-equity-bar"
      title={isProperty ? HOME_EQUITY_BAR.propertyTitle : HOME_EQUITY_BAR.title}
    >
      <Card grain="standard" padding="md">
        <div className={barStack()}>
          <p className={barWords()}>{homeEquityBarValue(value, { isProperty, isShare })}</p>
          <svg
            aria-hidden="true"
            className={barTrack()}
            preserveAspectRatio="none"
            viewBox="0 0 1 1"
          >
            <rect className={barPart({ part: "equity" })} data-part="equity" height="1" width="1" />
            <rect
              className={barPart({ part: "owed" })}
              data-part="owed"
              height="1"
              width={owedFraction}
            />
            {equity > 0 ? (
              <line className={barGap()} x1={owedFraction} x2={owedFraction} y2="1" />
            ) : null}
          </svg>
          <dl className={barKey()}>
            {rows.map(({ part, label, amount }) => (
              <div
                className={barRow()}
                data-testid={part === "equity" ? "mortgage-equity" : "mortgage-owed"}
                id={part === "equity" ? "mortgage-equity" : "mortgage-owed"}
                key={part}
              >
                <span aria-hidden="true" className={barSwatch({ part })} />
                <dt>{label}</dt>
                <dd className={barAmount()}>
                  <Money size="md" value={amount} />
                </dd>
              </div>
            ))}
          </dl>
          {shareNote ? <p className={barNote()}>{shareNote}</p> : null}
        </div>
      </Card>
    </PageSection>
  );
};
