import { PAY_BAR, PAY_PART_LABELS, payBeforeTaxLine } from "@flump/copy/pay";
import type { FigureWorking as Working, PayPartKey, PayShare } from "@flump/finance-engine";
import { Coins } from "@flump/icons/web";
import { Card, FigureWorking, Money, PageSection } from "@repo/ui";
import type { FC, ReactNode } from "react";
import {
  barAmount,
  barGap,
  barKey,
  barLabel,
  barPart,
  barRow,
  barShare,
  barStack,
  barSwatch,
  barTrack,
  barWords,
} from "./PayBar.styles";

export interface PayBarProps {
  /** The engine's `selectPayShares`. */
  shares: ReadonlyArray<PayShare>;
  /** A month's pay before tax. */
  beforeTax: number;
  beforeTaxWorking: Working;
  /** Under the key: what one pay day brings. */
  children?: ReactNode;
}

/** Each amount's element id; its working is named after it. */
const PART_IDS = {
  takeHome: "pay-part-take-home",
  incomeTax: "pay-part-income-tax",
  nationalInsurance: "pay-part-national-insurance",
  pension: "pay-part-pension",
  studentLoan: "pay-part-student-loan",
} as const satisfies Record<PayPartKey, string>;

/** A month's pay before tax, split into what is kept and what comes off. The list is its key. */
export const PayBar: FC<PayBarProps> = ({ shares, beforeTax, beforeTaxWorking, children }) => (
  <PageSection
    description={
      <span className={barWords()} data-widget-figure id="pay-before-tax">
        {payBeforeTaxLine(beforeTax)}
      </span>
    }
    icon={Coins}
    id="pay-bar"
    title={PAY_BAR.title}
    titleAddon={<FigureWorking id="pay-before-tax-working" working={beforeTaxWorking} />}
    tone="rose"
  >
    <Card grain="standard" padding="md">
      <div className={barStack()}>
        <svg
          aria-hidden="true"
          className={barTrack()}
          data-testid="pay-bar-track"
          id="pay-bar-track"
          preserveAspectRatio="none"
          viewBox="0 0 1 1"
        >
          {shares.map(({ part, start, end }) => (
            <rect
              className={barPart({ part })}
              data-part={part}
              height="1"
              key={part}
              width={end - start}
              x={start}
            />
          ))}
          {shares.slice(1).map(({ part, start }) => (
            <line className={barGap()} key={part} x1={start} x2={start} y2="1" />
          ))}
        </svg>
        <dl className={barKey()}>
          {shares.map(({ part, amount, share, working }) => (
            <div className={barRow()} data-figure key={part}>
              <dt className={barLabel()}>
                <span aria-hidden="true" className={barSwatch({ part })} />
                {PAY_PART_LABELS[part]}
                {working ? (
                  <FigureWorking id={`${PART_IDS[part]}-working`} working={working} />
                ) : null}
              </dt>
              <dd className={barShare()}>{share}</dd>
              <dd
                className={barAmount()}
                data-testid={`pay-part-${part}`}
                data-widget-figure
                id={PART_IDS[part]}
              >
                <Money size="md" value={amount} />
              </dd>
            </div>
          ))}
        </dl>
        {children}
      </div>
    </Card>
  </PageSection>
);
