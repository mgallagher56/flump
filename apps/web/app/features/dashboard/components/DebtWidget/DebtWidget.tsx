import { debtCardWords, HOME_CARD } from "@flump/copy/homeCards";
import type { FC } from "react";
import { QUICK_ACTION_ROUTES } from "~/components/navigation/quickActions";
import type { DebtSummary } from "~/utils/debtSummary";
import type { HomeCardLineView } from "../../homeCardLines";
import { SECTION_COLOURS } from "../../sectionColours";
import { WIDGET_ICONS } from "../../widgetIcons";
import { WidgetCard } from "../WidgetCard/WidgetCard";

export interface DebtWidgetProps {
  data?: DebtSummary | null;
  graph?: HomeCardLineView | null;
}

/** True when the card shows the debt-free date, an estimate that needs the page's notice. */
export const debtCardShowsEstimate = (data: DebtSummary | null | undefined): boolean =>
  Boolean(
    data &&
    data.totalDebt > 0 &&
    !data.debts?.some((debt) => debt.aprKnown === false) &&
    data.debtFreeDate,
  );

/**
 * The debt section card, the same for everyone (R4 ruling): the debt-free date at minimum
 * payments, labelled as an estimate. The total owed sits in the KPI strip, so it does not repeat.
 * No badges, no rate judgements.
 */
export const DebtWidget: FC<DebtWidgetProps> = ({ data = null, graph = null }) => {
  // An unset APR would be modelled as 0%, so the date is withheld and the user is asked for it.
  const aprUnknown = Boolean(data?.debts?.some((debt) => debt.aprKnown === false));
  const hasDebt = Boolean(data && data.totalDebt > 0);
  const date = hasDebt && !aprUnknown ? (data?.debtFreeDate ?? null) : null;

  // The line carries no figure (E16 P1.8), so the assumed rate itself is on the Debt page.
  const { line, link } = debtCardWords({
    hasDebt,
    aprUnknown,
    hasDate: date !== null,
    assumesRevertRate: (data?.promoRevertAssumed?.length ?? 0) > 0,
  });

  return (
    <WidgetCard
      colour={SECTION_COLOURS.debt}
      figure={date ? <span data-figure-kind="date">{date}</span> : null}
      graph={hasDebt ? graph : null}
      icon={WIDGET_ICONS.debt}
      id="debt"
      label={HOME_CARD.debt.label}
      line={line}
      link={{
        to: link.to === "add" ? QUICK_ACTION_ROUTES.addDebt : "/app/debt",
        label: link.label,
      }}
      title={HOME_CARD.debt.title}
      working={date ? (data?.workings?.debtFreeDate ?? null) : null}
    />
  );
};
