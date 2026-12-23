import { acrossAccounts, SUMMARY } from "@flump/copy/savings";
import { selectSavingsStrip } from "@flump/finance-engine";
import type { FigureWorking, SavingsInterestEstimate } from "@flump/finance-engine";
import { HeroFigure, KpiCard, KpiStrip } from "@repo/ui";
import type { FC, ReactElement } from "react";
import { SharedFigure } from "~/components/motion/SharedFigure/SharedFigure";
import { kpiFigure } from "./SavingsSummaryCards.styles";

export interface SavingsSummaryCardsProps {
  totalSavingsBalance: number;
  accountCount: number;
  /** Total saved each month across the accounts. Null or 0 hides the card. */
  monthlySaving: number | null;
  /**
   * Interest over the next 12 months on cash savings with a rate, before tax, split into ISA and
   * outside an ISA. Null or a total that rounds to £0 hides the card.
   */
  interest: SavingsInterestEstimate | null;
  /** ISA allowance used this tax year. Null or 0 reads "None this tax year". */
  isaUsed: number | null;
  /** An ISA was closed this tax year, so what was paid in reads "Not known" and says why. */
  isaClosedThisTaxYear?: boolean;
  /** True when an account has ISA in its name. False hides the ISA card. */
  hasIsaAccount: boolean;
  /** False outside the UK: no ISA card, and no part of the interest is called tax-free. */
  ukRules?: boolean;
  /** Engine-built workings for total savings, saved each month, interest and ISA paid in (W5 / G15). */
  workings?: {
    total?: FigureWorking | null;
    monthly?: FigureWorking | null;
    interest?: FigureWorking | null;
    isa?: FigureWorking | null;
  };
}

/**
 * The saved facts at the top of the page: the hero "Total savings", then a strip of up to 3 real
 * values, each a label and a figure with no caption under it (owner, 20 December 2026: the
 * "Across your accounts", interest and "since 6 April" captions left; each card's working still
 * says how its figure is made). A card without a real value is hidden (P3.3), never shown as £0 or 0%; when none is
 * set, one prompt replaces the strip (P3.2).
 */
export const SavingsSummaryCards: FC<SavingsSummaryCardsProps> = ({
  totalSavingsBalance,
  accountCount,
  monthlySaving,
  interest,
  isaUsed,
  isaClosedThisTaxYear,
  hasIsaAccount,
  ukRules = true,
  workings,
}) => {
  // Which cards show, their rounding and the interest sentence are the engine's (E12 S12).
  const cards: Array<ReactElement> = selectSavingsStrip({
    monthlySaving,
    interest,
    isaUsed,
    isaClosedThisTaxYear,
    hasIsaAccount,
    ukRules,
    workings,
  }).map((card) => {
    if (card.key === "monthly") {
      return (
        <KpiCard
          id="savings-monthly"
          key="monthly"
          label={SUMMARY.monthly}
          value={card.value}
          valueFormat={{ fractionDigits: 0 }}
          working={card.working ?? undefined}
        />
      );
    }
    if (card.key === "interest") {
      return (
        <KpiCard
          id="savings-interest"
          key="interest"
          label={SUMMARY.interestEarned}
          value={card.value}
          valueFormat={{ fractionDigits: 0 }}
          working={card.working ?? undefined}
        />
      );
    }
    return (
      <KpiCard
        id="savings-isa-used"
        key="isa"
        label={SUMMARY.isa}
        subtext={card.notKnown ? SUMMARY.isaNotKnownCaption : undefined}
        value={
          card.value ?? (
            <span className={kpiFigure()}>
              {card.notKnown ? SUMMARY.isaNotKnown : SUMMARY.isaNone}
            </span>
          )
        }
        valueFormat={{ fractionDigits: 0 }}
        working={card.working ?? undefined}
      />
    );
  });

  return (
    <>
      <HeroFigure
        frameValue={(value) => <SharedFigure name="savings-total">{value}</SharedFigure>}
        label={SUMMARY.total}
        subline={acrossAccounts(accountCount)}
        saved
        value={totalSavingsBalance}
        valueFormat={{ fractionDigits: 0 }}
        working={workings?.total ?? undefined}
        workingId="savings-total-working"
      />
      {cards.length > 0 ? (
        <KpiStrip columns={cards.length as 1 | 2 | 3}>{cards}</KpiStrip>
      ) : (
        <KpiStrip
          emptyPrompt={{
            title: SUMMARY.promptTitle,
            description: SUMMARY.promptDescription,
            id: "savings-kpi-prompt",
          }}
        >
          <KpiCard label={SUMMARY.monthly} value={null} />
          <KpiCard label={SUMMARY.interestEarned} value={null} />
        </KpiStrip>
      )}
    </>
  );
};
