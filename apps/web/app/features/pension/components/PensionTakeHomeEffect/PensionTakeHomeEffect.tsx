import {
  getUkTaxYearContext,
  incomeScenarioFromFacts,
  scenarioWithPublishedRates,
  whatIfSacrificeChange,
} from "@flump/finance-engine";
import type { ProfileFacts, UkTakeHomeOptions, UkWhatIfResult } from "@flump/finance-engine";
import {
  asAtTaxYear,
  CollapsibleDrawer,
  DELTA_TABLE_ROWS,
  formatMoney,
  InfoTip,
  ResultBlock,
  StatusBadge,
  Table,
  TaxRatesStatusBanner,
  TBody,
  Td,
  THead,
  Th,
  Tr,
  useTableSort,
} from "@repo/ui";
import { useMemo } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import {
  effectLink,
  effectNote,
  effectRoot,
  outcomeSuffix,
  quietValue,
} from "./PensionTakeHomeEffect.styles";

export const PENSION_TAKE_HOME_COPY = {
  outcomeLabel: "Change in take-home pay",
  perMonth: "a month",
  reachesPension: "Extra into your pension",
  reliefLabel: "Covered by tax and National Insurance relief",
  tableTitle: "Where the change in take-home pay comes from",
  partColumn: "Part",
  changeColumn: "Change a year",
  noChangeValue: "No change",
  noChange: "Move your contribution to see the estimated effect on take-home pay.",
  missing: "Add your employment type, salary and pension details in",
  missingLink: "Profile",
  missingTail: "to see the estimated effect on take-home pay.",
  methodSalarySacrifice: "Assumes the change is paid by salary sacrifice, like your contribution.",
  methodNetPay:
    "Assumes the change is taken from your pay before Income Tax, like your contribution.",
  methodAssumed: "Assumes the change is paid by salary sacrifice.",
} as const;

export interface PensionTakeHomeEffectData {
  /** Saved facts still missing before the engine can work out take-home pay. */
  missing: ReadonlyArray<string>;
  /** `null` when facts are missing or the change is zero. */
  result: UkWhatIfResult | null;
  /** True when the saved facts carry no pension method, so salary sacrifice is assumed. */
  methodAssumed: boolean;
  /**
   * The one line shown in place of the outcome when the year's rates for this person are not
   * published (Scottish 2027/28); null otherwise. Never a zero or a carried-forward figure.
   */
  refusalNotice: string | null;
  /** What the result leaves out (a student loan plan with no published threshold). */
  notes: ReadonlyArray<string>;
}

/**
 * The engine's take-home effect of changing the yearly pension contribution by `deltaYear`
 * pounds. Pure: the zone also reads it to decide whether the notice needs the unverified lead.
 */
export const computePensionTakeHomeEffect = (
  facts: ProfileFacts,
  deltaYear: number,
  opts: UkTakeHomeOptions = {},
): PensionTakeHomeEffectData => {
  const { scenario, missing } = incomeScenarioFromFacts(facts);
  const rounded = Math.round(deltaYear);
  const methodAssumed = scenario.pension === undefined;
  const checked = scenarioWithPublishedRates(scenario, opts);
  if (checked.status === "refused") {
    return {
      missing,
      result: null,
      methodAssumed,
      refusalNotice: missing.length === 0 ? checked.refusal.notice : null,
      notes: [],
    };
  }
  return {
    missing,
    result:
      missing.length === 0 && rounded !== 0
        ? whatIfSacrificeChange(checked.scenario, rounded, opts)
        : null,
    methodAssumed,
    refusalNotice: null,
    notes: checked.notes,
  };
};

export const isTakeHomeEffectUnverified = (effect: PensionTakeHomeEffectData): boolean =>
  Boolean(effect.result?.before.isUnverifiedEstimate || effect.result?.after.isUnverifiedEstimate);

export interface PensionTakeHomeEffectProps {
  effect: PensionTakeHomeEffectData;
}

const COMPONENT_ROWS = DELTA_TABLE_ROWS.filter((r) => r.key !== "pension");
const money = (n: number) => formatMoney(n, { fractionDigits: 0 }).text;
const signed = (n: number) => formatMoney(n, { fractionDigits: 0, signDisplay: "always" }).text;

/**
 * Where the change comes from, a row per part. Sorting only: a handful of fixed parts, so no
 * filter, and the natural order (Income Tax, then National Insurance) until a header is used.
 */
const ComponentTable: FC<{
  rows: typeof COMPONENT_ROWS;
  components: UkWhatIfResult["components"];
}> = ({ rows, components }) => {
  const { sortedRows, getSortProps } = useTableSort({
    rows,
    columns: {
      part: { value: (r) => r.label },
      change: { value: (r) => components[r.key], firstDirection: "desc" },
    },
  });
  return (
    <Table caption={PENSION_TAKE_HOME_COPY.tableTitle}>
      <THead>
        <Tr>
          <Th scope="col" text {...getSortProps("part")}>
            {PENSION_TAKE_HOME_COPY.partColumn}
          </Th>
          <Th numeric scope="col" {...getSortProps("change")}>
            {PENSION_TAKE_HOME_COPY.changeColumn}
          </Th>
        </Tr>
      </THead>
      <TBody>
        {sortedRows.map(({ key, label }) => (
          <Tr key={key}>
            <Th scope="row">{label}</Th>
            <Td label={PENSION_TAKE_HOME_COPY.changeColumn} numeric>
              {money(components[key])}
            </Td>
          </Tr>
        ))}
      </TBody>
    </Table>
  );
};

/**
 * The "Effect on take-home pay" tool's outcome: one figure (the monthly change) and two
 * supporting figures. Illustration only, inside the pension ScenarioZone. The standard
 * "Unverified estimate" sentence goes in the zone's one notice, not here.
 */
export const PensionTakeHomeEffect: FC<PensionTakeHomeEffectProps> = ({ effect }) => {
  const context = useMemo(() => getUkTaxYearContext(), []);
  const { missing, result } = effect;

  if (missing.length > 0) {
    return (
      <p
        className={effectNote()}
        data-testid="pension-take-home-effect"
        id="pension-take-home-effect"
      >
        {PENSION_TAKE_HOME_COPY.missing}{" "}
        <Link className={effectLink()} to="/app/profile#settings-age-and-pay">
          {PENSION_TAKE_HOME_COPY.missingLink}
        </Link>{" "}
        {PENSION_TAKE_HOME_COPY.missingTail}
      </p>
    );
  }
  if (effect.refusalNotice) {
    // Refused, never carried forward: one quiet line in place of the outcome.
    return (
      <p
        className={effectNote()}
        data-testid="pension-take-home-effect"
        id="pension-take-home-effect"
      >
        {effect.refusalNotice}
      </p>
    );
  }
  if (!result) {
    // At the saved contribution the outcome slot still reads as an outcome: "No change".
    return (
      <div
        className={effectRoot()}
        data-testid="pension-take-home-effect"
        id="pension-take-home-effect"
      >
        {/* The zone's one result card (E17 5A). "No change" is words, not a figure: body size
            until an input moves. */}
        <ResultBlock
          emptyPrompt={
            <span className={quietValue()} data-figure="takeHome.delta">
              {PENSION_TAKE_HOME_COPY.noChangeValue}
            </span>
          }
          figure={null}
          id="pension-take-home-result"
          label={PENSION_TAKE_HOME_COPY.outcomeLabel}
          note={PENSION_TAKE_HOME_COPY.noChange}
        />
      </div>
    );
  }

  const { before, after } = result;
  const takeHomeMonthly = result.deltaTakeHome / 12;
  const pensionMonthly = result.deltaPensionGross / 12;
  const reliefMonthly = Math.abs(pensionMonthly) - Math.abs(takeHomeMonthly);
  const rows = COMPONENT_ROWS.filter(({ key }) => result.components[key] !== 0);
  const methodNote = effect.methodAssumed
    ? PENSION_TAKE_HOME_COPY.methodAssumed
    : after.pensionMethod === "net-pay"
      ? PENSION_TAKE_HOME_COPY.methodNetPay
      : PENSION_TAKE_HOME_COPY.methodSalarySacrifice;

  return (
    <div
      className={effectRoot()}
      data-testid="pension-take-home-effect"
      id="pension-take-home-effect"
    >
      <TaxRatesStatusBanner
        calendarYear={context.calendarYear}
        isFallback={before.isFallback}
        kind={context.kind}
        ratesYear={before.ratesYear}
      />
      {/* The zone's one result card (E17 5A): the change in take-home pay, what reaches the
          pension as its one row, and the relief as its sentence. */}
      <ResultBlock
        figure={
          <span data-figure="takeHome.delta">
            {signed(takeHomeMonthly)}{" "}
            <span className={outcomeSuffix()}>{PENSION_TAKE_HOME_COPY.perMonth}</span>
          </span>
        }
        id="pension-take-home-result"
        label={PENSION_TAKE_HOME_COPY.outcomeLabel}
        labelAddon={
          <>
            <StatusBadge size="sm" variant="neutral">
              {asAtTaxYear(before.ratesYear)}
            </StatusBadge>
            {/* How the change is paid sits behind the "i" (owner item 23), not as a paragraph. */}
            <InfoTip id="pension-take-home-method" term="How the change is paid">
              {methodNote}
            </InfoTip>
          </>
        }
        note={[
          `${PENSION_TAKE_HOME_COPY.reliefLabel}: ${money(Math.max(0, reliefMonthly))} ${PENSION_TAKE_HOME_COPY.perMonth}.`,
          // What the change leaves out (a plan with no published threshold) is said beside it.
          ...effect.notes,
        ].join(" ")}
        row={{
          label: PENSION_TAKE_HOME_COPY.reachesPension,
          value: `${signed(pensionMonthly)} ${PENSION_TAKE_HOME_COPY.perMonth}`,
        }}
      />
      {rows.length > 0 ? (
        <CollapsibleDrawer title="Show details" variant="quiet">
          <ComponentTable components={result.components} rows={rows} />
        </CollapsibleDrawer>
      ) : null}
    </div>
  );
};

export default PensionTakeHomeEffect;
