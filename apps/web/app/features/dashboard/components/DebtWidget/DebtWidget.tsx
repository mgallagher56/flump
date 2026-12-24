import type { FC } from "react";
import { QUICK_ACTION_ROUTES } from "~/components/navigation/quickActions";
import type { DebtSummary } from "~/utils/debtSummary";
import type { HomeCardLineView } from "../../homeCardLines";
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

  const line = !hasDebt
    ? "Add a credit card or loan to see when it would be paid off."
    : aprUnknown
      ? "Add the APR on each debt to see a debt-free date."
      : date
        ? // The line carries no figure (E16 P1.8), so the assumed rate itself is on the Debt page.
          (data?.promoRevertAssumed?.length ?? 0) > 0
          ? "An estimate, paying each minimum and moving a cleared debt's payment to the next, with an assumed APR once a 0% deal ends."
          : "An estimate, paying each minimum and moving a cleared debt's payment to the next."
        : "Not paid off at the minimum payments you have added.";

  return (
    <WidgetCard
      figure={date ? <span data-figure-kind="date">{date}</span> : null}
      graph={hasDebt ? graph : null}
      icon={WIDGET_ICONS.debt}
      id="debt"
      label="Debt-free date (estimate)"
      line={line}
      link={
        !hasDebt
          ? { to: QUICK_ACTION_ROUTES.addDebt, label: "Add a debt" }
          : aprUnknown
            ? { to: "/app/debt", label: "Add your rates" }
            : { to: "/app/debt", label: "Open cards and loans" }
      }
      title="Cards and loans"
      working={date ? (data?.workings?.debtFreeDate ?? null) : null}
    />
  );
};
