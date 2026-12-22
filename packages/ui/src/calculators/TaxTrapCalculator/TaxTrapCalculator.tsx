import {
  TAX_TRAP_MORE,
  taxTrapAnnualAllowance,
  taxTrapGiftAidWorking,
  taxTrapReachNotAbove,
  taxTrapReachOverLimit,
  taxTrapReachTitle,
} from "@flump/copy/calculators";
import { persistOnboardingSeed } from "@flump/finance-engine";
import type { UkTaxRegion } from "@flump/finance-engine";
import {
  floorAtZero,
  percentFractionDigits,
  TAX_TRAP_EXAMPLE,
  TAX_TRAP_LIMITS,
  taxTrapTool,
} from "@flump/finance-engine/calculators";
import { ArrowRight } from "lucide-react";
import type { FC } from "react";
import { useId, useMemo, useState } from "react";
import { ProjectionNotice } from "../../patterns/ProjectionNotice/ProjectionNotice";
import { SimulatorSplitLayout } from "../../patterns/SimulatorSplitLayout/SimulatorSplitLayout";
import {
  ASSUMPTION_COPY,
  asAtTaxYear,
  DELTA_PANEL_COPY,
  pensionPreviewSentence,
} from "../../patterns/TakeHomeDeltaPanel/copy";
import type { AssumptionCode } from "../../patterns/TakeHomeDeltaPanel/copy";
import { TaxRatesStatusBanner } from "../../patterns/TaxRatesStatusBanner/TaxRatesStatusBanner";
import { Button } from "../../primitives/Button/Button";
import { CollapsibleDrawer } from "../../primitives/CollapsibleDrawer/CollapsibleDrawer";
import { DataList } from "../../primitives/DataList/DataList";
import { FormField } from "../../primitives/FormField/FormField";
import { Icon } from "../../primitives/Icon/Icon";
import { KpiCard } from "../../primitives/KpiCard/KpiCard";
import { LiveRegion } from "../../primitives/LiveRegion/LiveRegion";
import { formatMoney, formatNumber, Money } from "../../primitives/Money/Money";
import { Select } from "../../primitives/Select/Select";
import { SliderField } from "../../primitives/SliderField/SliderField";
import { StatusBadge } from "../../primitives/StatusBadge/StatusBadge";
import { Table, TBody, Td, THead, Th, Tr } from "../../primitives/Table/Table";
import { ctaLabel } from "../ctaLabel";
import {
  childcareStatus,
  factLine,
  TAX_TRAP_COPY,
  TAX_TRAP_DEFAULT_CTA,
  taperNote,
  taperRange,
} from "./copy";
import {
  taxTrapAssumptions,
  taxTrapBadges,
  taxTrapContent,
  taxTrapControls,
  taxTrapCta,
  taxTrapDetails,
  taxTrapHeader,
  taxTrapIntro,
  taxTrapLink,
  taxTrapNote,
  taxTrapOutcomes,
  taxTrapRoot,
  taxTrapSectionTitle,
  taxTrapTitle,
} from "./TaxTrapCalculator.styles";

export type TaxTrapRegion = UkTaxRegion;

export interface TaxTrapCalculatorProps {
  onSaveAndContinue?: (payload: TaxTrapSeedPayload) => void;
  ctaText?: string | null;
  /** When false, entered figures are not written to the onboarding seed in local storage. Default true. */
  persistSeed?: boolean;
  /** Tax year whose rates are used. Defaults to the year the engine says applies today. */
  taxYear?: string;
  /** Starting values (examples, not anyone's saved figures). */
  initialGrossIncome?: number;
  initialContribution?: number;
  initialRegion?: TaxTrapRegion;
  initialTaxableBenefits?: number;
  initialGiftAid?: number;
  /** Inside a tool page that already shows the title and description: hide this calculator's own title and intro. */
  embedded?: boolean;
  /**
   * The date the current tax year is worked out from. Defaults to today; tests and stories pass a
   * date to show the fallback-rates banner.
   */
  now?: Date;
}

/** What the CTA pre-fills for sign-up. Only the figure the visitor entered; nothing invented. */
export interface TaxTrapSeedPayload {
  annualIncome: number;
  inferredModules: Array<string>;
  timestamp: number;
}

const CHILDCARE_URL = "https://www.gov.uk/tax-free-childcare";

const money = (n: number) => formatMoney(n).text;
const pct = (n: number) =>
  formatNumber(n, { kind: "percent", fractionDigits: percentFractionDigits(n) }).text;

/**
 * Signed-out tool for the Personal Allowance taper. Every figure comes from the engine's
 * `taxTrapTool` (over `whatIfSacrificeChange` and `whatIfGrossChange`), which also holds the
 * limits, examples, the contribution cap, the refusal and the state choices; this component holds
 * no tax rates of its own.
 */
export const TaxTrapCalculator: FC<TaxTrapCalculatorProps> = ({
  onSaveAndContinue,
  ctaText = TAX_TRAP_DEFAULT_CTA,
  persistSeed = true,
  taxYear,
  initialGrossIncome = TAX_TRAP_EXAMPLE.grossIncome,
  initialContribution = TAX_TRAP_EXAMPLE.contribution,
  initialRegion = TAX_TRAP_EXAMPLE.region,
  initialTaxableBenefits = 0,
  initialGiftAid = 0,
  embedded = false,
  now,
}) => {
  const reachId = useId();
  const SectionHeading = embedded ? "h2" : "h3";
  // Held at 0 so a negative entry never reaches the engine.
  const [grossIncome, setGrossIncome] = useState(floorAtZero(initialGrossIncome));
  const [contribution, setContribution] = useState(floorAtZero(initialContribution));
  const [region, setRegion] = useState<TaxTrapRegion>(initialRegion);
  const [taxableBenefits, setTaxableBenefits] = useState(floorAtZero(initialTaxableBenefits));
  const [giftAid, setGiftAid] = useState(floorAtZero(initialGiftAid));

  const nowTime = now?.getTime();
  // The refusal line shows in place of the figures: Scotland in a year with no Scottish rates
  // (never carried forward), or more tax than the pay left to take it from.
  const tool = useMemo(
    () =>
      taxTrapTool({
        grossIncome,
        contribution,
        region,
        taxableBenefits,
        giftAid,
        taxYear,
        now: nowTime === undefined ? undefined : new Date(nowTime),
      }),
    [grossIncome, contribution, region, taxableBenefits, giftAid, taxYear, nowTime],
  );
  const { year, refusal, change, nextBefore, nextAfter, maxContribution, sacrifice } = tool;
  const { before, after } = change;
  const threshold = money(tool.taperStart);
  const assumptions = after.assumptions.filter(
    (a): a is { code: AssumptionCode; unverified: boolean } =>
      Object.hasOwn(ASSUMPTION_COPY, a.code),
  );

  const announcement = tool.announcement
    ? pensionPreviewSentence(
        money(tool.announcement.contribution),
        money(tool.announcement.takeHomeChange),
        money(tool.announcement.reachesPension),
      )
    : "";

  const handleSave = () => {
    const payload: TaxTrapSeedPayload = {
      annualIncome: grossIncome,
      inferredModules: ["tax", "pension"],
      timestamp: Date.now(),
    };
    if (persistSeed) {
      persistOnboardingSeed(payload);
    }
    if (onSaveAndContinue) {
      onSaveAndContinue(payload);
    } else if (typeof window !== "undefined") {
      window.location.href = "/signup";
    }
  };

  const controls = (
    <div className={taxTrapControls()}>
      <SliderField
        format="currency"
        label={TAX_TRAP_COPY.grossIncome}
        max={TAX_TRAP_LIMITS.grossIncome.max}
        min={TAX_TRAP_LIMITS.grossIncome.min}
        step={TAX_TRAP_LIMITS.grossIncome.step}
        value={grossIncome}
        onChange={(v) => setGrossIncome(floorAtZero(v))}
      />
      <SliderField
        format="currency"
        helperText={TAX_TRAP_COPY.contributionHelp}
        label={TAX_TRAP_COPY.contribution}
        max={maxContribution}
        min={TAX_TRAP_LIMITS.contribution.min}
        step={TAX_TRAP_LIMITS.contribution.step}
        value={sacrifice}
        onChange={(v) => setContribution(floorAtZero(v))}
      />
      <FormField label={TAX_TRAP_COPY.region}>
        {(field) => (
          <Select
            aria-describedby={field.describedBy}
            id={field.id}
            options={[
              { value: "ENGLAND_NI_WALES", label: TAX_TRAP_COPY.regionOptions.ENGLAND_NI_WALES },
              { value: "SCOTLAND", label: TAX_TRAP_COPY.regionOptions.SCOTLAND },
            ]}
            value={region}
            onChange={(e) => setRegion(e.target.value as TaxTrapRegion)}
          />
        )}
      </FormField>
      <CollapsibleDrawer title={TAX_TRAP_MORE.drawer} variant="quiet">
        <div className={taxTrapControls()}>
          <SliderField
            format="currency"
            helperText={TAX_TRAP_MORE.taxableBenefitsHelp}
            label={TAX_TRAP_MORE.taxableBenefits}
            {...TAX_TRAP_LIMITS.taxableBenefits}
            value={taxableBenefits}
            onChange={(v) => setTaxableBenefits(floorAtZero(v))}
          />
          <SliderField
            format="currency"
            helperText={TAX_TRAP_MORE.giftAidHelp}
            label={TAX_TRAP_MORE.giftAid}
            {...TAX_TRAP_LIMITS.giftAid}
            value={giftAid}
            onChange={(v) => setGiftAid(floorAtZero(v))}
          />
        </div>
      </CollapsibleDrawer>
    </div>
  );

  const factRows: Array<{ label: string; before: string; after: string }> = [
    {
      label: TAX_TRAP_COPY.factAdjustedNetIncome,
      before: money(before.adjustedNetIncome),
      after: money(after.adjustedNetIncome),
    },
    {
      label: TAX_TRAP_COPY.factPersonalAllowance,
      before: money(before.personalAllowance),
      after: money(after.personalAllowance),
    },
    {
      label: TAX_TRAP_COPY.factTakeHome,
      before: money(before.takeHome),
      after: money(after.takeHome),
    },
    {
      label: TAX_TRAP_COPY.factNextThousand,
      before: pct(nextBefore.effectiveMarginalRatePct),
      after: pct(nextAfter.effectiveMarginalRatePct),
    },
    {
      label: TAX_TRAP_MORE.factShare,
      before: pct(0),
      after: pct(tool.contributionSharePercent),
    },
  ];

  const { reach } = tool;
  const reachBlock =
    reach.kind === "estimate" ? (
      <div className={taxTrapNote()}>
        <SectionHeading className={taxTrapSectionTitle()} id={reachId}>
          {taxTrapReachTitle(tool.taperStart)}
        </SectionHeading>
        <DataList
          items={[
            {
              id: "contribution",
              label: TAX_TRAP_MORE.reachContribution,
              valueDisplay: money(reach.contribution),
            },
            {
              id: "share",
              label: TAX_TRAP_MORE.reachShare,
              valueDisplay: pct(reach.sharePercent),
            },
            {
              id: "takeHome",
              label: TAX_TRAP_MORE.reachTakeHome,
              valueDisplay: money(reach.takeHomeReduction),
            },
          ]}
          labelledBy={reachId}
        />
        <p>{taxTrapAnnualAllowance(tool.pensionAnnualAllowance)}</p>
      </div>
    ) : (
      <p className={taxTrapNote()} data-testid="tax-trap-reach" id="tax-trap-reach">
        {reach.kind === "notAbove"
          ? taxTrapReachNotAbove(reach.adjustedNetIncome, tool.taperStart)
          : taxTrapReachOverLimit(reach.maxContribution, tool.taperStart)}
      </p>
    );

  const content = (
    <div className={taxTrapContent()}>
      {/* The tax year sits at the top of the results, in the same place as the pay rise tool. */}
      <div className={taxTrapBadges()}>
        <StatusBadge variant="neutral">{asAtTaxYear(before.ratesYear)}</StatusBadge>
      </div>
      {/* Only when the rates are a fallback or provisional year, so a normal year still shows one notice. */}
      {tool.banner.show ? (
        <TaxRatesStatusBanner
          calendarYear={tool.banner.calendarYear}
          isFallback={tool.banner.isFallback}
          kind={tool.banner.kind}
          ratesYear={before.ratesYear}
        />
      ) : null}
      {/* Illustration outcomes, not saved figures, so plain outcome cards rather than a KpiStrip.
          One outcome and one supporting figure (P1, first view at most 3 figures); the Personal
          Allowance and the before and after table are in the details. */}
      <div className={taxTrapOutcomes()} data-density="compact" data-testid="tax-trap-outcomes">
        <KpiCard
          label={
            tool.takeHome.down
              ? TAX_TRAP_COPY.kpiTakeHomeReduction
              : TAX_TRAP_COPY.kpiTakeHomeChange
          }
          subtext={
            tool.hasContribution ? TAX_TRAP_COPY.kpiTakeHomeSubtext : TAX_TRAP_COPY.noContribution
          }
          value={tool.takeHome.amount}
        />
        <KpiCard
          label={
            tool.taxAndNi.down
              ? TAX_TRAP_COPY.kpiTaxAndNiReduction
              : TAX_TRAP_COPY.kpiTaxAndNiChange
          }
          subtext={
            tool.hasContribution
              ? TAX_TRAP_COPY.kpiTaxAndNiSubtext
              : TAX_TRAP_COPY.noContributionTaxAndNi
          }
          value={<Money size="lg" value={tool.taxAndNi.amount} />}
        />
      </div>

      {ctaText === null ? null : (
        <Button className={taxTrapCta()} size="md" variant="primary" onClick={handleSave}>
          {ctaLabel(ctaText)} <Icon icon={ArrowRight} size="sm" />
        </Button>
      )}

      <CollapsibleDrawer title={TAX_TRAP_COPY.details} variant="quiet">
        <div className={taxTrapDetails()}>
          <p className={taxTrapNote()} data-testid="tax-trap-fact-line">
            {factLine(threshold)}
          </p>

          <Table caption={TAX_TRAP_COPY.factsCaption}>
            <THead>
              <Tr>
                <Th scope="col">{TAX_TRAP_COPY.factColumn}</Th>
                <Th numeric scope="col">
                  {TAX_TRAP_COPY.beforeColumn}
                </Th>
                <Th numeric scope="col">
                  {TAX_TRAP_COPY.afterColumn}
                </Th>
              </Tr>
            </THead>
            <TBody>
              {factRows.map((row) => (
                <Tr key={row.label}>
                  <Th scope="row">{row.label}</Th>
                  <Td label={TAX_TRAP_COPY.beforeColumn} numeric>
                    {row.before}
                  </Td>
                  <Td label={TAX_TRAP_COPY.afterColumn} numeric>
                    {row.after}
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>

          {reachBlock}

          <p className={taxTrapNote()} data-testid="tax-trap-taper-note">
            {taperNote(threshold)} {taperRange(threshold, money(tool.taperEnd))}
          </p>

          <div className={taxTrapNote()}>
            <SectionHeading className={taxTrapSectionTitle()}>
              {TAX_TRAP_COPY.childcareHeading}
            </SectionHeading>
            <p data-testid="tax-trap-childcare-status">
              {childcareStatus(money(after.adjustedNetIncome), tool.childcareOver)}
            </p>
            <p>
              {TAX_TRAP_COPY.childcareNote}{" "}
              <a className={taxTrapLink()} href={CHILDCARE_URL} rel="noreferrer" target="_blank">
                {TAX_TRAP_COPY.childcareSource}
              </a>
            </p>
          </div>

          {assumptions.length > 0 ? (
            <div className={taxTrapAssumptions()}>
              <SectionHeading className={taxTrapSectionTitle()}>
                {TAX_TRAP_COPY.assumptionsHeading}
              </SectionHeading>
              <ul>
                {assumptions.map((a) => (
                  <li key={a.code}>
                    {ASSUMPTION_COPY[a.code]}
                    {a.unverified ? ` ${DELTA_PANEL_COPY.notConfirmed}` : ""}
                  </li>
                ))}
                {tool.inputs.taxableBenefits > 0 ? <li>{TAX_TRAP_MORE.benefitsWorking}</li> : null}
                {tool.inputs.giftAid > 0 ? (
                  <li>{taxTrapGiftAidWorking(tool.giftAidGrossUp)}</li>
                ) : null}
              </ul>
            </div>
          ) : null}
        </div>
      </CollapsibleDrawer>

      {/* The one notice. For an unverified estimate it leads with the full sentence (P4.3), so
          no separate badge repeats it. */}
      <ProjectionNotice lead={tool.unverified ? DELTA_PANEL_COPY.unverifiedBanner : undefined} />
    </div>
  );

  return (
    <div className={taxTrapRoot()} data-testid="tax-trap-calculator-tool">
      {embedded ? null : (
        <div className={taxTrapHeader()}>
          <h2 className={taxTrapTitle()}>{TAX_TRAP_COPY.title}</h2>
          <p className={taxTrapIntro()}>{TAX_TRAP_COPY.intro}</p>
        </div>
      )}

      <SimulatorSplitLayout
        content={
          refusal ? (
            <div className={taxTrapContent()}>
              <div className={taxTrapBadges()}>
                <StatusBadge variant="neutral">{asAtTaxYear(year)}</StatusBadge>
              </div>
              <p className={taxTrapNote()} data-testid="tax-trap-refusal">
                {refusal.notice}
              </p>
              {ctaText === null ? null : (
                <Button className={taxTrapCta()} size="md" variant="primary" onClick={handleSave}>
                  {ctaLabel(ctaText)} <Icon icon={ArrowRight} size="sm" />
                </Button>
              )}
            </div>
          ) : (
            content
          )
        }
        contentLabel={TAX_TRAP_COPY.contentLabel}
        controls={controls}
        controlsLabel={TAX_TRAP_COPY.controlsLabel}
      />
      {/* Outside both branches, so a refusal that replaces the figures is read out too. */}
      <LiveRegion debounceMs={1000} message={refusal?.notice ?? announcement} visuallyHidden />
    </div>
  );
};

export default TaxTrapCalculator;
