import { TAKE_HOME } from "@flump/copy/pension";
import { potChangeBasis, potChangeLabel, potChangeValue } from "@flump/copy/pensionPot";
import { getUkTaxYearContext } from "@flump/finance-engine";
import type {
  ContributionChange,
  ContributionChangeRowKey,
  UkWhatIfResult,
} from "@flump/finance-engine";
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

/** The engine's take-home effect of a contribution change (E12 S12). */
type PensionTakeHomeEffectData = ContributionChange;

export interface PensionTakeHomeEffectProps {
  effect: PensionTakeHomeEffectData;
}

const COMPONENT_ROWS = DELTA_TABLE_ROWS.filter(
  (r): r is { key: ContributionChangeRowKey; label: string } => r.key !== "pension",
);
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
    <Table caption={TAKE_HOME.tableTitle}>
      <THead>
        <Tr>
          <Th scope="col" text {...getSortProps("part")}>
            {TAKE_HOME.partColumn}
          </Th>
          <Th numeric scope="col" {...getSortProps("change")}>
            {TAKE_HOME.changeColumn}
          </Th>
        </Tr>
      </THead>
      <TBody>
        {sortedRows.map(({ key, label }) => (
          <Tr key={key}>
            <Th scope="row">{label}</Th>
            <Td label={TAKE_HOME.changeColumn} numeric>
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
  const { missing, result, figures } = effect;

  if (missing.length > 0) {
    return (
      <p
        className={effectNote()}
        data-testid="pension-take-home-effect"
        id="pension-take-home-effect"
      >
        {TAKE_HOME.missingBefore}{" "}
        <Link className={effectLink()} to="/app/profile#settings-age-and-pay">
          {TAKE_HOME.missingLink}
        </Link>{" "}
        {TAKE_HOME.missingAfter}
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
  if (!result || !figures) {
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
              {TAKE_HOME.noChangeValue}
            </span>
          }
          figure={null}
          id="pension-take-home-result"
          label={TAKE_HOME.outcomeLabel}
          note={TAKE_HOME.noChange}
        />
      </div>
    );
  }

  // The monthly figures, the parts that change and the method are the engine's (E12 S12).
  const { before } = result;
  const { takeHomeMonthly, pensionMonthly, potChange, reliefMonthly } = figures;
  const rows = COMPONENT_ROWS.filter(({ key }) => figures.rowKeys.includes(key));
  const methodNote =
    figures.method === "assumed"
      ? TAKE_HOME.methodAssumed
      : figures.method === "net-pay"
        ? TAKE_HOME.methodNetPay
        : TAKE_HOME.methodSalarySacrifice;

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
          pension and what it could come to in the pot as its rows, and the relief as its sentence. */}
      <ResultBlock
        figure={
          <span data-figure="takeHome.delta">
            {signed(takeHomeMonthly)} <span className={outcomeSuffix()}>{TAKE_HOME.perMonth}</span>
          </span>
        }
        id="pension-take-home-result"
        label={TAKE_HOME.outcomeLabel}
        labelAddon={
          <>
            <StatusBadge size="sm" variant="neutral">
              {asAtTaxYear(before.ratesYear)}
            </StatusBadge>
            {/* How the change is paid sits behind the "i" (owner item 23), not as a paragraph. */}
            <InfoTip id="pension-take-home-method" term={TAKE_HOME.methodTerm}>
              {methodNote}
            </InfoTip>
          </>
        }
        note={[
          `${TAKE_HOME.reliefLabel}: ${money(reliefMonthly)} ${TAKE_HOME.perMonth}.`,
          potChangeBasis,
          // What the change leaves out (a plan with no published threshold) is said beside it.
          ...effect.notes,
        ].join(" ")}
        row={[
          {
            label: TAKE_HOME.reachesPension,
            value: `${signed(pensionMonthly)} ${TAKE_HOME.perMonth}`,
          },
          { id: "pension-pot-change", label: potChangeLabel, value: potChangeValue(potChange) },
        ]}
      />
      {rows.length > 0 ? (
        <CollapsibleDrawer title={TAKE_HOME.showDetails} variant="quiet">
          <ComponentTable components={result.components} rows={rows} />
        </CollapsibleDrawer>
      ) : null}
    </div>
  );
};
