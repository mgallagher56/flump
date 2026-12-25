import type {
  BusinessCostDto,
  BusinessDateDto,
  BusinessOverviewResponse,
} from "@flump/api-contract";
import {
  BUSINESS_AMOUNT_WORD,
  BUSINESS_PAGE as COPY,
  businessCostLine,
  businessMonthLine,
} from "@flump/copy/business";
import { BUSINESS_DATES, BUSINESS_MONEY } from "@flump/copy/businessMoney";
import { businessCostTotals, groupBusinessCosts } from "@flump/finance-engine/business-costs";
import type { BusinessCostRow } from "@flump/finance-engine/business-costs";
import { groupBusinessDates } from "@flump/finance-engine/business-money";
import { formatCurrency } from "@flump/format";
import { Briefcase, CalendarCheck, CalendarDays, History, Plus } from "@flump/icons/web";
import {
  Button,
  Card,
  CollapsibleSection,
  DataList,
  dataListRowLink,
  EmptyState,
  formatDate,
  HeroFigure,
  Icon,
  InlineAlert,
  PageBody,
  PageHeader,
  PageSection,
} from "@repo/ui";
import type { DataListItem, PageAction } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import type { FC } from "react";
import { PlusPrompt } from "~/features/plus/components/PlusPrompt/PlusPrompt";
import { useAddParam } from "~/hooks/useAddParam";
import type { SaveState } from "~/hooks/useIntentSave";
import type { BusinessSave } from "../../business";
import { useBusinessForms } from "../../useBusinessForms";
import type { BusinessRecordKind } from "../../useBusinessForms";
import { BusinessAccountant } from "../BusinessAccountant/BusinessAccountant";
import { BusinessBalance } from "../BusinessBalance/BusinessBalance";
import { BusinessDateList } from "../BusinessDateList/BusinessDateList";
import { BusinessDates } from "../BusinessDates/BusinessDates";
import { BusinessDialogs } from "../BusinessDialogs/BusinessDialogs";
import { BusinessMoneyIn } from "../BusinessMoneyIn/BusinessMoneyIn";
import { BusinessOwed } from "../BusinessOwed/BusinessOwed";
import { BusinessPayments } from "../BusinessPayments/BusinessPayments";
import { rowButton, rowLine } from "./BusinessView.styles";

/** The business's own pages: its Home, what it pays for, what was paid and came in, and its dates. */
export type BusinessPageName = "home" | "costs" | "payments" | "money-in" | "dates";

export interface BusinessViewProps extends BusinessOverviewResponse {
  page: BusinessPageName;
  today: string;
  /** The person's own currency. */
  currency: string;
  state: SaveState;
  save: (request: BusinessSave) => void;
}

const DESCRIPTION: Record<BusinessPageName, string> = {
  home: COPY.description,
  costs: COPY.costsDescription,
  payments: COPY.paymentsDescription,
  "money-in": BUSINESS_MONEY.description,
  dates: BUSINESS_DATES.description,
};

/** Home is headed by the company's own name. */
const TITLE: Partial<Record<BusinessPageName, string>> = {
  costs: COPY.costsTitle,
  payments: COPY.paymentsTitle,
  "money-in": BUSINESS_MONEY.title,
  dates: BUSINESS_DATES.title,
};

/** What the add button's link adds on each page. */
const PAGE_ADDS: Record<BusinessPageName, BusinessRecordKind> = {
  home: "cost",
  costs: "cost",
  payments: "payment",
  "money-in": "money-in",
  dates: "date",
};

const NOUN = { one: "cost", other: "costs" };

/** Home shows the next few only: Costs has them all. */
const COMING_UP = 5;
/** And the first few dates still to do, any that have passed before the rest. */
const NEXT_DATES = 3;

/**
 * The pages under `/app/business`. One view, as its forms open over any of them and are
 * saved, refused and closed in the same way (`useBusinessForms`).
 */
export const BusinessView: FC<BusinessViewProps> = ({
  page,
  today,
  currency,
  state,
  save,
  ...overview
}) => {
  const { business, costs, payments, dates, moneyIn } = overview;
  const forms = useBusinessForms(overview, state, save);
  const { open, error, add, edit, finish, nameIt } = forms;
  const money = (amount: number, other = currency) =>
    formatCurrency(amount, other, { fractionDigits: 2 });

  const totals = businessCostTotals(costs);
  const groups = groupBusinessCosts(costs, today);
  const adds = {
    cost: { label: COPY.addCost, icon: Plus, onSelect: () => add("cost"), id: "business-add-cost" },
    payment: {
      label: COPY.addPayment,
      icon: Plus,
      onSelect: () => add("payment"),
      id: "business-add-payment",
    },
    "money-in": {
      label: BUSINESS_MONEY.add,
      icon: Plus,
      onSelect: () => add("money-in"),
      id: "business-add-money-in",
    },
    date: {
      label: BUSINESS_DATES.add,
      icon: Plus,
      onSelect: () => add("date"),
      id: "business-add-date",
    },
  } satisfies Record<BusinessRecordKind, PageAction>;

  // The add button's links (`BUSINESS_ADDS`) open the form here. Before there is a business to add
  // to, it is named first.
  useAddParam(() => {
    if (!business) {
      nameIt();
    } else {
      add(PAGE_ADDS[page]);
    }
  });

  const rowOf = (row: BusinessCostRow<BusinessCostDto>): DataListItem => {
    const { cost, amount } = row;
    const line = businessCostLine(row, { money, date: formatDate });
    return {
      id: cost.id,
      label: (
        <button
          data-focus-managed=""
          className={cx(rowButton(), dataListRowLink())}
          type="button"
          onClick={() => edit({ of: "cost", item: cost })}
        >
          {cost.name}
        </button>
      ),
      secondary: line ? <span className={rowLine()}>{line}</span> : undefined,
      ...(amount === null
        ? { valueDisplay: COPY.varies }
        : { value: amount, valueProps: { currency, fractionDigits: 2 as const } }),
      valueSecondary: BUSINESS_AMOUNT_WORD[cost.frequency],
    };
  };
  const listOf = (rows: Array<BusinessCostRow<BusinessCostDto>>, label: string) => (
    <Card grain="standard" padding="none">
      <DataList interactive items={rows.map(rowOf)} label={label} noun={NOUN} />
    </Card>
  );

  const openDate = (item: BusinessDateDto) => edit({ of: "date", item });
  const { passed, ahead } = groupBusinessDates(dates, today);
  const nextDates = [...passed, ...ahead].slice(0, NEXT_DATES);
  const comingUp = groups.active.filter((row) => row.nextDate !== null).slice(0, COMING_UP);
  const noActiveCosts = (
    <EmptyState
      description={COPY.noActiveDescription}
      headingLevel={page === "home" ? "h2" : "h3"}
      size="sm"
      title={COPY.noActiveTitle}
    />
  );
  const receiptNotice = state.receiptError ? (
    <InlineAlert tone="danger">{state.receiptError}</InlineAlert>
  ) : state.receiptLimit ? (
    <PlusPrompt refused kind="receipts" />
  ) : null;

  return (
    <PageBody>
      <PageHeader
        actions={
          business && page === "home" ? (
            <Button size="sm" variant="outline" onClick={nameIt}>
              {COPY.editName}
            </Button>
          ) : undefined
        }
        description={business ? DESCRIPTION[page] : undefined}
        pageActions={business && page === "home" ? [adds.payment, adds.cost] : undefined}
        title={business ? (TITLE[page] ?? business.name) : COPY.title}
      />
      {error && open === null ? <InlineAlert tone="danger">{error}</InlineAlert> : null}
      {/* A receipt is saved after its payment, from any page the payment was opened on. */}
      {receiptNotice}
      {business && page === "home" ? (
        <>
          {totals.regular > 0 ? (
            <HeroFigure
              explain={`${COPY.yearExplain} ${COPY.record}`}
              id="business-year"
              label={COPY.yearTitle}
              subline={businessMonthLine(money(totals.aMonth), totals.regular)}
              value={totals.aYear}
              valueFormat={{ currency, fractionDigits: 2 }}
            />
          ) : null}
          {nextDates.length > 0 ? (
            <PageSection
              domain="budget"
              icon={CalendarDays}
              id="business-next-dates"
              title={BUSINESS_DATES.title}
            >
              <BusinessDateList
                dates={nextDates}
                label={BUSINESS_DATES.title}
                today={today}
                onDone={finish}
                onOpen={openDate}
              />
            </PageSection>
          ) : null}
          <BusinessBalance
            costs={costs}
            currency={currency}
            money={money}
            moneyIn={moneyIn}
            payments={payments}
            saved={business.balance}
            today={today}
            onType={forms.typeBalance}
          />
          <BusinessOwed currency={currency} payments={payments} onRepay={forms.repay} />
          {comingUp.length > 0 ? (
            <PageSection
              domain="budget"
              icon={CalendarCheck}
              id="business-coming-up"
              title={COPY.comingUpTitle}
            >
              {listOf(comingUp, COPY.comingUpTitle)}
            </PageSection>
          ) : null}
          {groups.active.length === 0 ? noActiveCosts : null}
          <BusinessAccountant
            currency={currency}
            moneyIn={moneyIn}
            payments={payments}
            today={today}
          />
        </>
      ) : null}
      {business && page === "costs" ? (
        <>
          <PageSection
            domain="budget"
            icon={Briefcase}
            id="business-costs"
            pageActions={[adds.cost]}
            title={COPY.activeTitle}
          >
            {groups.active.length > 0 ? listOf(groups.active, COPY.activeTitle) : noActiveCosts}
          </PageSection>
          {groups.planned.length > 0 ? (
            <PageSection
              description={COPY.plannedDescription}
              domain="budget"
              icon={CalendarCheck}
              id="business-planned"
              title={COPY.plannedTitle}
            >
              {listOf(groups.planned, COPY.plannedTitle)}
            </PageSection>
          ) : null}
          {groups.ended.length > 0 ? (
            <CollapsibleSection
              domain="budget"
              icon={History}
              id="business-ended"
              persistKey="business.ended"
              title={COPY.endedTitle}
            >
              {listOf(groups.ended, COPY.endedTitle)}
            </CollapsibleSection>
          ) : null}
        </>
      ) : null}
      {business && page === "payments" ? (
        <>
          <BusinessOwed currency={currency} payments={payments} onRepay={forms.repay} />
          <BusinessPayments
            addPayment={adds.payment}
            currency={currency}
            money={money}
            payments={payments}
            today={today}
            onOpen={(item) => edit({ of: "payment", item })}
          />
        </>
      ) : null}
      {business && page === "money-in" ? (
        <BusinessMoneyIn
          addMoneyIn={adds["money-in"]}
          currency={currency}
          money={money}
          moneyIn={moneyIn}
          payments={payments}
          today={today}
          onOpen={(item) => edit({ of: "money-in", item })}
        />
      ) : null}
      {business && page === "dates" ? (
        <BusinessDates
          addDate={adds.date}
          dates={dates}
          today={today}
          onDone={finish}
          onOpen={openDate}
          onStart={(starter) => add("date", starter)}
        />
      ) : null}
      {business ? null : (
        <EmptyState
          action={<Button onClick={nameIt}>{COPY.start}</Button>}
          description={COPY.emptyDescription}
          headingLevel="h2"
          icon={<Icon icon={Briefcase} size="lg" />}
          title={COPY.emptyTitle}
          tone="card"
        />
      )}

      <BusinessDialogs
        {...overview}
        currency={currency}
        forms={forms}
        money={money}
        today={today}
      />
    </PageBody>
  );
};
