import {
  PortfolioSnapshot,
  SAMPLE_HOUSEHOLDS,
  selectDebtTotals,
  selectHeadlineFigures,
  selectHousingCost,
  selectLoanToValue,
} from "@flump/finance-engine";
import type { SampleHouseholdKey } from "@flump/finance-engine";
import { CalendarCheck, CreditCard, House } from "@flump/icons/web";
import type { FC, ReactElement, ReactNode } from "react";
import { IconTile } from "../../primitives/IconTile/IconTile";
import type { IconTileDomain } from "../../primitives/IconTile/IconTile";
import { KpiCard } from "../../primitives/KpiCard/KpiCard";
import { formatMoney } from "../../primitives/Money/Money";
import {
  BREATHING_ROOM_LABEL,
  breathingRoomPhrase,
} from "../BreathingRoomPreview/BreathingRoomPreview.wording";
import { HeroFigure } from "../HeroFigure/HeroFigure";
import { KpiStrip } from "../KpiStrip/KpiStrip";
import {
  dashboardPreviewRoot,
  dashboardSectionGrid,
  sectionCard,
  sectionCardFigure,
  sectionCardHeader,
  sectionCardLabel,
  sectionCardLine,
  sectionCardTitle,
} from "./DashboardPreview.styles";

export interface DashboardPreviewProps {
  id?: string;
  household?: SampleHouseholdKey;
  className?: string;
}

interface SnapshotSectionItem {
  id: string;
  title: string;
  label: string;
  figure: string;
  line: ReactNode;
  domain: IconTileDomain;
  icon: typeof CalendarCheck;
}

const countFormat = new Intl.NumberFormat("en-GB");
const percentFormat = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });

/**
 * A sample household's dashboard: the net worth hero, a `KpiStrip`, then section cards. Every
 * figure comes from the engine over the `SAMPLE_HOUSEHOLDS` fixture, each figure appears
 * once, and a card whose figure it does not know is left out (no invented fallback).
 */
export const DashboardPreview: FC<DashboardPreviewProps> = ({
  id = "dashboard-preview",
  household = "renter",
  className,
}) => {
  const fixture = SAMPLE_HOUSEHOLDS[household].fixture;
  const snapshot = new PortfolioSnapshot(fixture.accounts, fixture.details);
  const headline = selectHeadlineFigures(fixture, { snapshot });
  const { netWorth, homeEstimate, pensions } = headline.netWorth;
  const { consumerDebt, studentLoans, mortgage } = selectDebtTotals(snapshot);
  const budget = headline.budget.status === "known" ? headline.budget.value : null;
  const cover = headline.monthsOfCover.status === "known" ? headline.monthsOfCover.value : null;
  const loanToValue = selectLoanToValue(snapshot);
  const ltv = loanToValue.status === "known" ? loanToValue.value : null;
  const housingCost = selectHousingCost(
    fixture.profile,
    headline.takeHome,
    snapshot,
    fixture.accounts,
    fixture.budget,
  );
  const rent =
    housingCost.status === "known" && housingCost.value.kind === "rent" ? housingCost.value : null;
  const gbp = (value: number) => formatMoney(value, { fractionDigits: 0 }).text;

  // The strip: what is left over, then what is owed outside the mortgage, then pensions. The
  // mortgage has its own section card, so it is not repeated here.
  const owedOutsideMortgage = consumerDebt + studentLoans;
  const kpis: Array<ReactElement> = [];
  if (budget) {
    kpis.push(
      <KpiCard
        key="left-over"
        label="Left over each month"
        subtext="From your budget"
        value={budget.surplus}
        valueFormat={{ fractionDigits: 0 }}
      />,
    );
  }
  if (owedOutsideMortgage > 0) {
    kpis.push(
      <KpiCard
        key="owed"
        label="What you owe"
        value={owedOutsideMortgage}
        valueFormat={{ fractionDigits: 0 }}
      />,
    );
  }
  if (pensions > 0) {
    kpis.push(
      <KpiCard
        key="pension"
        label="Pension pots"
        value={pensions}
        valueFormat={{ fractionDigits: 0 }}
      />,
    );
  }

  const sections: Array<SnapshotSectionItem> = [];
  // Housing first (owner feedback, 20 Dec 2026): the mortgage, or for a renting household the
  // rent in the same place, so switching the sample swaps one card for the other.
  if (mortgage > 0) {
    sections.push({
      id: "mortgage",
      title: "Mortgage",
      label: "Balance",
      figure: gbp(mortgage),
      line: ltv ? `${percentFormat.format(ltv.percent)}% loan to value` : "Repayment mortgage",
      domain: "mortgage",
      icon: House,
    });
  } else if (rent) {
    sections.push({
      id: "rent",
      title: "Rent",
      label: "Each month",
      figure: gbp(rent.monthly),
      line: `${percentFormat.format(rent.sharePct)}% of your take-home pay`,
      domain: "budget",
      icon: House,
    });
  }
  if (budget) {
    // Mirrors the app's Budget card: spending each month, with breathing room as its one line.
    sections.push({
      id: "budget",
      title: "Budget",
      label: "Spending each month",
      figure: gbp(budget.outgoings),
      line: cover ? (
        <>
          {BREATHING_ROOM_LABEL}: {breathingRoomPhrase(cover.months)}
        </>
      ) : (
        "Bills and living costs in your budget."
      ),
      domain: "pay",
      icon: CalendarCheck,
    });
  }
  sections.push({
    id: "accounts",
    title: "Accounts",
    // A count, not a balance: for some households cash equals net worth, and a figure is shown
    // once.
    label: "Accounts you track",
    figure: countFormat.format(fixture.accounts.length),
    line: "Updated in your monthly check-in",
    domain: "net-worth",
    icon: CreditCard,
  });

  return (
    <div className={`${dashboardPreviewRoot()} ${className ?? ""}`.trim()} data-testid={id} id={id}>
      <HeroFigure
        id={`${id}-net-worth`}
        label={homeEstimate > 0 ? "Net worth, including your home estimate" : "Net worth"}
        value={netWorth}
        valueFormat={{ fractionDigits: 0 }}
      />

      {kpis.length > 0 && (
        <div data-testid={`${id}-kpis`}>
          <KpiStrip columns={kpis.length >= 3 ? 3 : kpis.length === 2 ? 2 : 1}>{kpis}</KpiStrip>
        </div>
      )}

      <div className={dashboardSectionGrid()} data-testid={`${id}-sections`}>
        {sections.map((sec) => (
          <div
            className={sectionCard()}
            data-section-card={sec.id}
            data-testid={`${id}-section-${sec.id}`}
            key={sec.id}
          >
            <div className={sectionCardHeader()}>
              <IconTile domain={sec.domain} icon={sec.icon} />
              <h3 className={sectionCardTitle()} id={`${id}-title-${sec.id}`}>
                {sec.title}
              </h3>
            </div>
            <p className={sectionCardLabel()}>{sec.label}</p>
            <p className={sectionCardFigure()}>{sec.figure}</p>
            <p className={sectionCardLine()}>{sec.line}</p>
          </div>
        ))}
      </div>
    </div>
  );
};

export default DashboardPreview;
