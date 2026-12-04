import { selectSavingsStrip } from "@flump/finance-engine";
import type { FigureWorking, SavingsInterestEstimate } from "@flump/finance-engine";
import { HeroFigure, KpiCard, KpiStrip } from "@repo/ui";
import type { FC, ReactElement } from "react";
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
  /** True when an account has ISA in its name. False hides the ISA card. */
  hasIsaAccount: boolean;
  /** Engine-built workings for total savings, saved each month, interest and ISA paid in (W5 / G15). */
  workings?: {
    total?: FigureWorking | null;
    monthly?: FigureWorking | null;
    interest?: FigureWorking | null;
    isa?: FigureWorking | null;
  };
}

export const ISA_NONE = "None";

export const INTEREST_LABEL = "Interest over the next 12 months";

export const KPI_PROMPT_TITLE =
  "Add what you save each month and your interest rates to see more here";

/**
 * The saved facts at the top of the page: the hero "Total savings", then a strip of up to 3 real
 * values. A card without a real value is hidden (P3.3), never shown as £0 or 0%; when none is
 * set, one prompt replaces the strip (P3.2).
 */
export const SavingsSummaryCards: FC<SavingsSummaryCardsProps> = ({
  totalSavingsBalance,
  accountCount,
  monthlySaving,
  interest,
  isaUsed,
  hasIsaAccount,
  workings,
}) => {
  const single = accountCount === 1;
  // Which cards show, their rounding and the interest sentence are the engine's (E12 S12).
  const cards: Array<ReactElement> = selectSavingsStrip({
    monthlySaving,
    interest,
    isaUsed,
    hasIsaAccount,
    workings,
  }).map((card) => {
    if (card.key === "monthly") {
      return (
        <KpiCard
          id="savings-monthly"
          key="monthly"
          label="Saved each month"
          subtext={single ? "Into your account" : "Across your accounts"}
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
          label={INTEREST_LABEL}
          subtext={card.subtext}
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
        label="Paid into ISAs this tax year"
        subtext="From what you save each month, since 6 April"
        value={card.value ?? <span className={kpiFigure()}>{ISA_NONE}</span>}
        valueFormat={{ fractionDigits: 0 }}
        working={card.working ?? undefined}
      />
    );
  });

  return (
    <>
      <HeroFigure
        label="Total savings"
        subline={`Across ${accountCount === 1 ? "1 savings or investment account" : `${accountCount} savings and investment accounts`}`}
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
            title: KPI_PROMPT_TITLE,
            description: "Edit an account in the list below to add them.",
            id: "savings-kpi-prompt",
          }}
        >
          <KpiCard label="Saved each month" value={null} />
          <KpiCard label={INTEREST_LABEL} value={null} />
        </KpiStrip>
      )}
    </>
  );
};

export default SavingsSummaryCards;
