import { persistOnboardingSeed } from "@flump/finance-engine";
import type { OnboardingSeedPayload, PayoffResult } from "@flump/finance-engine";
import {
  canAddDebt,
  canRemoveDebt,
  DEBT_METHODS_EXAMPLE_DEBTS,
  DEBT_METHODS_EXAMPLE_EXTRA,
  DEBT_METHODS_LIMITS,
  debtMethodsAnnouncement,
  debtMethodsPayoffDuration,
  debtMethodsTool,
  debtRowAmount,
  debtRowRate,
  floorAtZero,
  newDebtRow,
} from "@flump/finance-engine/calculators";
import type { DebtMethodCard, DebtMethodsRow } from "@flump/finance-engine/calculators";
import { Plus } from "@flump/icons/web";
import { ArrowRight } from "lucide-react";
import type { FC } from "react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ProjectionNotice } from "../../patterns/ProjectionNotice/ProjectionNotice";
import { SimulatorSplitLayout } from "../../patterns/SimulatorSplitLayout/SimulatorSplitLayout";
import { Button } from "../../primitives/Button/Button";
import { CollapsibleDrawer } from "../../primitives/CollapsibleDrawer/CollapsibleDrawer";
import { CurrencyInput } from "../../primitives/CurrencyInput/CurrencyInput";
import { controlProps, FormField } from "../../primitives/FormField/FormField";
import { Icon } from "../../primitives/Icon/Icon";
import { KpiCard } from "../../primitives/KpiCard/KpiCard";
import { LiveRegion } from "../../primitives/LiveRegion/LiveRegion";
import { formatMoney, Money } from "../../primitives/Money/Money";
import { PercentInput } from "../../primitives/PercentInput/PercentInput";
import { SliderField } from "../../primitives/SliderField/SliderField";
import { Table, TBody, Td, THead, Th, Tr } from "../../primitives/Table/Table";
import { ctaLabel } from "../ctaLabel";
import {
  debtAddButton,
  debtContent,
  debtControls,
  debtCta,
  debtDetails,
  debtDrawers,
  debtExplainer,
  debtHeader,
  debtIntro,
  debtList,
  debtOutcomes,
  debtOutcomeText,
  debtRoot,
  debtRow,
  debtRowActions,
  debtRowFields,
  debtRowLegend,
  debtTitle,
} from "./DebtSnowballCalculator.styles";

/** Every user-facing string, in one place (COPY-AUDIT, PR 10, debt snowball rows). */
export const DEBT_SNOWBALL_COPY = {
  title: "Debt payoff methods compared",
  intro:
    "Compare the estimated debt-free date and total interest when the extra payment goes to the highest rate first (avalanche) or the smallest balance first (snowball).",
  debtLegend: (n: number, kind?: string) => (kind ? `Debt ${n}: ${kind}` : `Debt ${n}`),
  balance: "Balance",
  rate: "Interest rate (APR)",
  minimum: "Minimum payment a month",
  edit: "Edit",
  editLabel: (n: number) => `Edit debt ${n} rate and minimum payment`,
  remove: "Remove",
  removeLabel: (n: number) => `Remove debt ${n}`,
  add: "Add a debt",
  extra: "Extra payment a month",
  extraHelp: "Paid on top of every minimum payment.",
  kpiDate: "Estimated debt-free date",
  dateSame: "The same with either method.",
  /** "With the highest rate first. Smallest balance first: October 2029." */
  dateAvalancheSooner: (snowballDate: string) =>
    `With the highest rate first. Smallest balance first: ${snowballDate}.`,
  /** "With the smallest balance first. Highest rate first: October 2029." */
  dateSnowballSooner: (avalancheDate: string) =>
    `With the smallest balance first. Highest rate first: ${avalancheDate}.`,
  notPaidOff: "Not paid off at these payments",
  notPaidOffDetail: "The debts are not paid off at these payments.",
  kpiAvalanche: "Total interest, highest rate first (avalanche)",
  kpiSnowball: "Total interest, smallest balance first (snowball)",
  nothingOwed: "No balance to repay",
  nothingOwedDetail: "There is no debt balance to pay off.",
  nothingOwedInterest: "No interest, as there is no balance.",
  details: "Show details",
  detailsCaption: "Estimated payoff for each method",
  methodColumn: "Method",
  dateColumn: "Debt-free date",
  durationColumn: "Time to pay off",
  interestColumn: "Total interest",
  avalancheRow: "Highest rate first",
  snowballRow: "Smallest balance first",
  explainerTitle: "How the two methods differ",
  explainer:
    "Both methods pay every minimum and put the extra payment on one debt at a time. Highest rate first puts it on the debt with the highest interest rate; smallest balance first puts it on the smallest balance. When a debt is paid off, its payment moves to the next one.",
  controlsLabel: "Your debts",
  contentLabel: "Estimated payoff",
  /** Short form (E42): the starting debts are sample data, labelled "Example" (copy guide 7.4). */
  shortFormLegend: (n: number, kind?: string) =>
    kind ? `Example debt ${n}: ${kind}` : `Debt ${n}`,
  changeDetails: "Change the debt details",
  /** "Estimated interest £1,864" */
  shortFormInterest: (amount: string) => `Estimated interest ${amount}`,
} as const;

export const DEBT_SNOWBALL_DEFAULT_CTA = "Continue to sign up";

/** Spoken after inputs settle (COPY-AUDIT rows for the live region): both methods, same fields. */
export const debtSnowballAnnouncement = (
  comparison: {
    avalanche: PayoffResult;
    snowball: PayoffResult;
  },
  nothingOwed = false,
): string => {
  const { avalanche, snowball } = comparison;
  const branch = debtMethodsAnnouncement(comparison, nothingOwed);
  if (branch === "nothingOwed") {
    return "Illustration: there is no debt balance to pay off";
  }
  if (branch === "notPaidOff") {
    return "Illustration: the debts are not paid off at these payments";
  }
  return `Illustration: highest rate first, estimated debt-free date ${avalanche.debtFreeDate}, total interest ${money(
    avalanche.totalInterest,
  )}. Smallest balance first, estimated debt-free date ${snowball.debtFreeDate}, total interest ${money(
    snowball.totalInterest,
  )}`;
};

const money = (n: number) => formatMoney(n).text;

/** Copy guide 4.3: durations over 24 months read as years and months (the engine's rule). */
export const formatPayoffDuration = debtMethodsPayoffDuration;

type DebtRowState = DebtMethodsRow;

/** The engine's starting examples, where the two orders differ (RESCORE Appendix B, debt item 1). */
export const STARTING_DEBTS: ReadonlyArray<DebtRowState> = DEBT_METHODS_EXAMPLE_DEBTS;

/**
 * The short form's starting examples (owner, 20 December 2026): four debts at typical UK rates and
 * balances. The smallest balance has a low rate, so smallest balance first puts the extra on the
 * personal loan while highest rate first puts it on the store card, and the two ways clear the
 * debts in different orders with different dates and interest.
 */
export const SHORT_FORM_STARTING_DEBTS: ReadonlyArray<DebtRowState> = [
  { id: "d1", kind: "credit card", type: "credit_card", balance: 4800, apr: 24.9, minimum: 145 },
  { id: "d2", kind: "store card", type: "credit_card", balance: 2000, apr: 29.9, minimum: 60 },
  { id: "d3", kind: "personal loan", type: "loan", balance: 1500, apr: 7.9, minimum: 50 },
  { id: "d4", kind: "car finance", type: "loan", balance: 7200, apr: 10.9, minimum: 230 },
];

/** What the button pre-fills for sign-up: only the total the visitor entered. */
export type DebtSnowballSeedPayload = OnboardingSeedPayload & {
  mode: "DEBT";
  totalUnsecuredDebt: number;
};

export interface DebtSnowballCalculatorProps {
  onSaveAndContinue?: (payload: DebtSnowballSeedPayload) => void;
  ctaText?: string | null;
  /** When false, entered figures are not written to the onboarding seed in local storage. Default true. */
  persistSeed?: boolean;
  /** Starting extra payment a month (an example, not anyone's saved figure). */
  initialExtraPayment?: number;
  /** Inside a tool page that already shows the title and description: hide this calculator's own title and intro. */
  embedded?: boolean;
  /**
   * The short form for a marketing page (E42 section 4.4): no title, intro or button, the seed is
   * never written, it starts with four example debts, only the balances and the extra payment
   * show until "Change the details" is opened, the extra payment has no helper line, and the two
   * ways sit side by side with equal weight. Default false.
   */
  shortForm?: boolean;
}

/**
 * Signed-out tool: highest rate first (avalanche) and smallest balance first (snowball) side by
 * side, with the same fields for each. Every figure comes from the engine's
 * `compareAvalancheAndSnowball`; this component only clamps inputs and formats results.
 */
export const DebtSnowballCalculator: FC<DebtSnowballCalculatorProps> = ({
  onSaveAndContinue,
  ctaText = DEBT_SNOWBALL_DEFAULT_CTA,
  persistSeed = true,
  initialExtraPayment = DEBT_METHODS_EXAMPLE_EXTRA,
  embedded = false,
  shortForm = false,
}) => {
  const startingDebts = shortForm ? SHORT_FORM_STARTING_DEBTS : STARTING_DEBTS;
  const [debts, setDebts] = useState<Array<DebtRowState>>(() =>
    startingDebts.map((d) => ({ ...d })),
  );
  const [extraPayment, setExtraPayment] = useState(floorAtZero(initialExtraPayment));
  // Rows whose rate and minimum are open. All start closed, so about three inputs show (P1.7).
  const [openRows, setOpenRows] = useState<ReadonlySet<string>>(() => new Set());
  // Short form: one toggle opens every row's rate and minimum, Remove and Add a debt together.
  const [detailsOpen, setDetailsOpen] = useState(false);
  const nextId = useRef(startingDebts.length + 1);
  const panelIdBase = useId();
  const detailsPanelId = `${panelIdBase}-details`;
  // Keyboard focus follows the row that was added, or the row before one that was removed, so it
  // is never lost when a button unmounts.
  const rowRefs = useRef(new Map<string, HTMLFieldSetElement>());
  const focusRowId = useRef<string | null>(null);

  useEffect(() => {
    const id = focusRowId.current;
    if (!id) {
      return;
    }
    focusRowId.current = null;
    rowRefs.current.get(id)?.querySelector<HTMLInputElement>("input")?.focus();
  }, [debts]);

  const updateDebt = (id: string, patch: Partial<DebtRowState>) =>
    setDebts((rows) => rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));

  const toggleRow = (id: string) =>
    setOpenRows((open) => {
      const next = new Set(open);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });

  const addDebt = () => {
    if (!canAddDebt(debts.length)) {
      return;
    }
    const id = `d${nextId.current++}`;
    focusRowId.current = id;
    // A new debt has nothing filled in, so its rate and minimum start open.
    setOpenRows((open) => new Set(open).add(id));
    setDebts((rows) => (canAddDebt(rows.length) ? [...rows, newDebtRow(id)] : rows));
  };

  const removeDebt = (id: string) => {
    if (!canRemoveDebt(debts.length)) {
      return;
    }
    const index = debts.findIndex((row) => row.id === id);
    const remaining = debts.filter((row) => row.id !== id);
    focusRowId.current = remaining[Math.max(0, index - 1)]?.id ?? null;
    setDebts((rows) => (canRemoveDebt(rows.length) ? rows.filter((row) => row.id !== id) : rows));
  };

  const tool = useMemo(() => debtMethodsTool({ debts, extraPayment }), [debts, extraPayment]);
  const { comparison, nothingOwed, totalDebt } = tool;
  const { avalanche, snowball } = comparison;

  const handleSave = () => {
    const payload: DebtSnowballSeedPayload = {
      mode: "DEBT",
      totalUnsecuredDebt: totalDebt,
      inferredModules: ["accounts", "debt", "budget"],
      timestamp: Date.now(),
    };
    if (persistSeed && !shortForm) {
      persistOnboardingSeed(payload);
    }
    if (onSaveAndContinue) {
      onSaveAndContinue(payload);
    } else if (typeof window !== "undefined") {
      window.location.href = "/signup";
    }
  };

  // The earlier of the two dates; the caption names which method it is, in words.
  const dateValue =
    tool.date.kind === "nothingOwed" ? (
      <span className={debtOutcomeText()}>{DEBT_SNOWBALL_COPY.nothingOwed}</span>
    ) : tool.date.kind === "notPaidOff" ? (
      DEBT_SNOWBALL_COPY.notPaidOff
    ) : (
      tool.date.date
    );
  const dateSubtext =
    tool.date.kind === "nothingOwed"
      ? DEBT_SNOWBALL_COPY.nothingOwedDetail
      : tool.date.kind === "notPaidOff"
        ? DEBT_SNOWBALL_COPY.notPaidOffDetail
        : tool.date.kind === "same"
          ? DEBT_SNOWBALL_COPY.dateSame
          : tool.date.kind === "avalancheSooner"
            ? DEBT_SNOWBALL_COPY.dateAvalancheSooner(tool.date.otherDate)
            : DEBT_SNOWBALL_COPY.dateSnowballSooner(tool.date.otherDate);

  // Supporting cards carry no caption: the label says enough (P1.5), and each method's date and
  // time to pay off sit in "Show details".
  const methodCard = (label: string, card: DebtMethodCard) => (
    <KpiCard
      label={label}
      subtext={
        card.kind === "nothingOwed"
          ? DEBT_SNOWBALL_COPY.nothingOwedInterest
          : card.kind === "paidOff"
            ? undefined
            : DEBT_SNOWBALL_COPY.notPaidOffDetail
      }
      value={
        card.kind === "notPaidOff" ? (
          DEBT_SNOWBALL_COPY.notPaidOff
        ) : (
          <Money size="lg" value={card.totalInterest} />
        )
      }
    />
  );

  // Short form: the "Change the details" toggle governs every row; otherwise each row's own Edit.
  const showRowActions = !shortForm || detailsOpen;

  // Short form: one card per way, the same fields and weight, neither marked as better (E42 4.4).
  const shortFormCard = (label: string, result: PayoffResult, card: DebtMethodCard) => (
    <KpiCard
      label={label}
      subtext={
        card.kind === "nothingOwed"
          ? DEBT_SNOWBALL_COPY.nothingOwedInterest
          : card.kind === "paidOff"
            ? DEBT_SNOWBALL_COPY.shortFormInterest(money(card.totalInterest))
            : DEBT_SNOWBALL_COPY.notPaidOffDetail
      }
      value={
        card.kind === "nothingOwed" ? (
          <span className={debtOutcomeText()}>{DEBT_SNOWBALL_COPY.nothingOwed}</span>
        ) : card.kind === "paidOff" ? (
          result.debtFreeDate
        ) : (
          DEBT_SNOWBALL_COPY.notPaidOff
        )
      }
    />
  );

  const controls = (
    <div className={debtControls()}>
      <div
        className={debtList({ paired: shortForm && !detailsOpen })}
        id={shortForm ? detailsPanelId : undefined}
      >
        {debts.map((row, index) => {
          const n = index + 1;
          const open = shortForm ? detailsOpen : openRows.has(row.id);
          const panelId = `${panelIdBase}-${row.id}`;
          return (
            <fieldset
              className={debtRow()}
              key={row.id}
              ref={(el) => {
                if (el) {
                  rowRefs.current.set(row.id, el);
                } else {
                  rowRefs.current.delete(row.id);
                }
              }}
            >
              {/* The legend stays the fieldset's first child so it names the group. */}
              <legend className={debtRowLegend()}>
                {shortForm
                  ? DEBT_SNOWBALL_COPY.shortFormLegend(n, row.kind)
                  : DEBT_SNOWBALL_COPY.debtLegend(n, row.kind)}
              </legend>
              {/* Before the fields in the DOM, as on screen, so focus order matches. */}
              <div className={debtRowActions()}>
                {shortForm ? null : (
                  <Button
                    aria-controls={panelId}
                    aria-expanded={open}
                    aria-label={DEBT_SNOWBALL_COPY.editLabel(n)}
                    flush={showRowActions && debts.length > 1 ? "start" : "both"}
                    size="sm"
                    variant="ghost"
                    onClick={() => toggleRow(row.id)}
                  >
                    {DEBT_SNOWBALL_COPY.edit}
                  </Button>
                )}
                {showRowActions && debts.length > 1 ? (
                  <Button
                    aria-label={DEBT_SNOWBALL_COPY.removeLabel(n)}
                    flush="end"
                    size="sm"
                    variant="ghost"
                    onClick={() => removeDebt(row.id)}
                  >
                    {DEBT_SNOWBALL_COPY.remove}
                  </Button>
                ) : null}
              </div>
              {/* Balance, then (behind Edit) the minimum beside it and the rate below. */}
              <div className={debtRowFields()} id={panelId}>
                <FormField label={DEBT_SNOWBALL_COPY.balance}>
                  {(field) => (
                    <CurrencyInput
                      {...controlProps(field)}
                      min={DEBT_METHODS_LIMITS.balance.min}
                      size="sm"
                      value={row.balance}
                      onValueChange={(v) => updateDebt(row.id, { balance: debtRowAmount(v) })}
                    />
                  )}
                </FormField>
                {open ? (
                  <>
                    <FormField label={DEBT_SNOWBALL_COPY.minimum}>
                      {(field) => (
                        <CurrencyInput
                          {...controlProps(field)}
                          min={DEBT_METHODS_LIMITS.minimum.min}
                          size="sm"
                          value={row.minimum}
                          onValueChange={(v) => updateDebt(row.id, { minimum: debtRowAmount(v) })}
                        />
                      )}
                    </FormField>
                    <FormField label={DEBT_SNOWBALL_COPY.rate}>
                      {(field) => (
                        <PercentInput
                          {...controlProps(field)}
                          decimals={1}
                          max={DEBT_METHODS_LIMITS.rate.max}
                          min={DEBT_METHODS_LIMITS.rate.min}
                          size="sm"
                          value={row.apr}
                          onValueChange={(v) =>
                            updateDebt(row.id, {
                              apr: debtRowRate(v),
                            })
                          }
                        />
                      )}
                    </FormField>
                  </>
                ) : null}
              </div>
            </fieldset>
          );
        })}
        {shortForm && detailsOpen && canAddDebt(debts.length) ? (
          <Button className={debtAddButton()} size="sm" variant="outline" onClick={addDebt}>
            <Icon icon={Plus} size="sm" /> {DEBT_SNOWBALL_COPY.add}
          </Button>
        ) : null}
      </div>

      {shortForm ? (
        <Button
          aria-controls={detailsPanelId}
          aria-expanded={detailsOpen}
          className={debtAddButton()}
          size="sm"
          variant="outline"
          onClick={() => setDetailsOpen((open) => !open)}
        >
          {DEBT_SNOWBALL_COPY.changeDetails}
        </Button>
      ) : null}

      {!shortForm && canAddDebt(debts.length) ? (
        <Button className={debtAddButton()} size="sm" variant="outline" onClick={addDebt}>
          <Icon icon={Plus} size="sm" /> {DEBT_SNOWBALL_COPY.add}
        </Button>
      ) : null}

      <SliderField
        format="currency"
        helperText={shortForm ? undefined : DEBT_SNOWBALL_COPY.extraHelp}
        label={DEBT_SNOWBALL_COPY.extra}
        max={DEBT_METHODS_LIMITS.extra.max}
        min={DEBT_METHODS_LIMITS.extra.min}
        step={DEBT_METHODS_LIMITS.extra.step}
        value={extraPayment}
        onChange={(v) => setExtraPayment(floorAtZero(v))}
      />
    </div>
  );

  const detailRows = [
    { label: DEBT_SNOWBALL_COPY.avalancheRow, result: avalanche },
    { label: DEBT_SNOWBALL_COPY.snowballRow, result: snowball },
  ];

  const content = (
    <div className={debtContent()}>
      {/* Illustration outcomes, not saved figures. One outcome, then the two methods with the
          same fields (COPY-AUDIT R1). */}
      <div
        className={debtOutcomes({ shortForm })}
        data-density="compact"
        data-testid="debt-snowball-outcomes"
      >
        {shortForm ? (
          <>
            {shortFormCard(DEBT_SNOWBALL_COPY.avalancheRow, avalanche, tool.avalanche)}
            {shortFormCard(DEBT_SNOWBALL_COPY.snowballRow, snowball, tool.snowball)}
          </>
        ) : (
          <>
            <KpiCard label={DEBT_SNOWBALL_COPY.kpiDate} subtext={dateSubtext} value={dateValue} />
            {methodCard(DEBT_SNOWBALL_COPY.kpiAvalanche, tool.avalanche)}
            {methodCard(DEBT_SNOWBALL_COPY.kpiSnowball, tool.snowball)}
          </>
        )}
      </div>

      {shortForm || ctaText === null ? null : (
        <Button className={debtCta()} size="md" variant="primary" onClick={handleSave}>
          {ctaLabel(ctaText)} <Icon icon={ArrowRight} size="sm" />
        </Button>
      )}

      {/* Both quiet drawers in one column, so they sit with one even gap. */}
      <div className={debtDrawers()}>
        {!shortForm && tool.showDetails ? (
          <CollapsibleDrawer title={DEBT_SNOWBALL_COPY.details} variant="quiet">
            <div className={debtDetails()}>
              <Table caption={DEBT_SNOWBALL_COPY.detailsCaption}>
                <THead>
                  <Tr>
                    <Th scope="col">{DEBT_SNOWBALL_COPY.methodColumn}</Th>
                    <Th scope="col">{DEBT_SNOWBALL_COPY.dateColumn}</Th>
                    <Th scope="col">{DEBT_SNOWBALL_COPY.durationColumn}</Th>
                    <Th numeric scope="col">
                      {DEBT_SNOWBALL_COPY.interestColumn}
                    </Th>
                  </Tr>
                </THead>
                <TBody>
                  {detailRows.map(({ label, result }) => (
                    <Tr key={label}>
                      <Th scope="row">{label}</Th>
                      <Td label={DEBT_SNOWBALL_COPY.dateColumn}>{result.debtFreeDate}</Td>
                      <Td label={DEBT_SNOWBALL_COPY.durationColumn}>
                        {debtMethodsPayoffDuration(result.months)}
                      </Td>
                      <Td label={DEBT_SNOWBALL_COPY.interestColumn} numeric>
                        {money(result.totalInterest)}
                      </Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            </div>
          </CollapsibleDrawer>
        ) : null}

        {/* Closed by default so the first view keeps to the outcome (P1). */}
        <CollapsibleDrawer title={DEBT_SNOWBALL_COPY.explainerTitle} variant="quiet">
          <p className={debtExplainer()}>{DEBT_SNOWBALL_COPY.explainer}</p>
        </CollapsibleDrawer>
      </div>

      <ProjectionNotice />

      <LiveRegion
        debounceMs={1000}
        message={debtSnowballAnnouncement(comparison, nothingOwed)}
        visuallyHidden
      />
    </div>
  );

  return (
    <div className={debtRoot()} data-testid="debt-snowball-tool">
      {embedded || shortForm ? null : (
        <div className={debtHeader()}>
          <h2 className={debtTitle()}>{DEBT_SNOWBALL_COPY.title}</h2>
          <p className={debtIntro()}>{DEBT_SNOWBALL_COPY.intro}</p>
        </div>
      )}

      <SimulatorSplitLayout
        content={content}
        contentLabel={DEBT_SNOWBALL_COPY.contentLabel}
        controls={controls}
        controlsLabel={DEBT_SNOWBALL_COPY.controlsLabel}
      />
    </div>
  );
};

export default DebtSnowballCalculator;
