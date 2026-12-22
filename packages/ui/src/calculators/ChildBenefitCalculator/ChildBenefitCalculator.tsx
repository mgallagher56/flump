import {
  CHILD_BENEFIT,
  CHILD_BENEFIT_TOOL,
  CHILD_BENEFIT_TOOL_CHILDREN,
  childBenefitRows,
  childBenefitToolAnnouncement,
  childBenefitWorking,
} from "@flump/copy/childBenefit";
import { persistOnboardingSeed } from "@flump/finance-engine";
import type { OnboardingSeedPayload } from "@flump/finance-engine";
import {
  CHILD_BENEFIT_TOOL_EXAMPLE,
  CHILD_BENEFIT_TOOL_LIMITS,
  childBenefitTool,
} from "@flump/finance-engine/calculators";
import type { ChildBenefitToolInput } from "@flump/finance-engine/calculators";
import { ArrowRight } from "lucide-react";
import type { FC } from "react";
import { useMemo, useState } from "react";
import { ProjectionNotice } from "../../patterns/ProjectionNotice/ProjectionNotice";
import { SimulatorSplitLayout } from "../../patterns/SimulatorSplitLayout/SimulatorSplitLayout";
import { asAtTaxYear } from "../../patterns/TakeHomeDeltaPanel/copy";
import { TaxRatesStatusBanner } from "../../patterns/TaxRatesStatusBanner/TaxRatesStatusBanner";
import { Button } from "../../primitives/Button/Button";
import { CollapsibleDrawer } from "../../primitives/CollapsibleDrawer/CollapsibleDrawer";
import { FormField } from "../../primitives/FormField/FormField";
import { Icon } from "../../primitives/Icon/Icon";
import { KpiCard } from "../../primitives/KpiCard/KpiCard";
import { LiveRegion } from "../../primitives/LiveRegion/LiveRegion";
import { Money } from "../../primitives/Money/Money";
import { Select } from "../../primitives/Select/Select";
import { SliderField } from "../../primitives/SliderField/SliderField";
import { StatusBadge } from "../../primitives/StatusBadge/StatusBadge";
import { ctaLabel } from "../ctaLabel";
import {
  childBenefitBadges,
  childBenefitContent,
  childBenefitControls,
  childBenefitCta,
  childBenefitHeader,
  childBenefitIntro,
  childBenefitLink,
  childBenefitNote,
  childBenefitOutcomes,
  childBenefitOutcomeText,
  childBenefitRoot,
  childBenefitTitle,
} from "./ChildBenefitCalculator.styles";

export const CHILD_BENEFIT_DEFAULT_CTA = "Continue to sign up";

/** What the button pre-fills for sign-up: the page to show. No number or income is kept. */
export type ChildBenefitSeedPayload = OnboardingSeedPayload;

export interface ChildBenefitCalculatorProps {
  onSaveAndContinue?: (payload: ChildBenefitSeedPayload) => void;
  ctaText?: string | null;
  /** When false, nothing is written to the onboarding seed in local storage. Default true. */
  persistSeed?: boolean;
  /** Starting values (examples, not anyone's saved figures). */
  initialValues?: Partial<ChildBenefitToolInput>;
  /** Inside a tool page that already shows the title and description: hide this calculator's own title and intro. */
  embedded?: boolean;
  /** The date the tax year is read from. Defaults to today; tests and stories pass one. */
  now?: Date;
}

/**
 * Public tool: what Child Benefit pays a year for a number of children, and the High Income Child
 * Benefit Charge on the higher of two partners' incomes. The figures and words are those of the
 * Income page's Child Benefit section (`childBenefitTool`, `@flump/copy/childBenefit`), shared with
 * the phone. It never says whether the person can get Child Benefit, and nothing typed is saved or
 * sent.
 */
export const ChildBenefitCalculator: FC<ChildBenefitCalculatorProps> = ({
  onSaveAndContinue,
  ctaText = CHILD_BENEFIT_DEFAULT_CTA,
  persistSeed = true,
  initialValues,
  embedded = false,
  now,
}) => {
  const [values, setValues] = useState<ChildBenefitToolInput>(() => ({
    ...CHILD_BENEFIT_TOOL_EXAMPLE,
    ...initialValues,
  }));
  const set = (change: Partial<ChildBenefitToolInput>) =>
    setValues((was) => ({ ...was, ...change }));

  const nowTime = now?.getTime();
  const { year, banner, rules, estimate } = useMemo(
    () => childBenefitTool(values, nowTime === undefined ? undefined : new Date(nowTime)),
    [values, nowTime],
  );

  const handleSave = () => {
    const payload: ChildBenefitSeedPayload = { inferredModules: ["tax"], timestamp: Date.now() };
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
    <div className={childBenefitControls()}>
      <FormField label={CHILD_BENEFIT.children}>
        {(field) => (
          <Select
            aria-describedby={field.describedBy}
            id={field.id}
            options={CHILD_BENEFIT_TOOL_CHILDREN}
            value={String(values.children)}
            onChange={(event) => set({ children: Number(event.target.value) })}
          />
        )}
      </FormField>
      <SliderField
        format="currency"
        helperText={CHILD_BENEFIT.incomeHint}
        label={CHILD_BENEFIT.income}
        {...CHILD_BENEFIT_TOOL_LIMITS.higherIncome}
        value={values.higherIncome}
        onChange={(higherIncome) => set({ higherIncome })}
        // A blank income is not £0: the charge is then not known.
        onClear={() => set({ higherIncome: null })}
      />
    </div>
  );

  const content = (
    <div className={childBenefitContent()}>
      <div className={childBenefitBadges()}>
        <StatusBadge variant="neutral">{asAtTaxYear(year)}</StatusBadge>
      </div>
      {/* Only for a fallback or provisional year, so a normal year still shows one notice. */}
      {banner.show ? (
        <TaxRatesStatusBanner
          calendarYear={banner.calendarYear}
          isFallback={banner.isFallback}
          kind={banner.kind}
          ratesYear={year}
        />
      ) : null}
      {/* Illustration outcomes, not saved figures, so plain outcome cards rather than a KpiStrip. */}
      <div
        className={childBenefitOutcomes()}
        data-density="compact"
        data-testid="child-benefit-outcomes"
        id="child-benefit-outcomes"
      >
        {childBenefitRows(estimate, rules).map((row) => (
          <KpiCard
            key={row.id}
            label={row.label}
            subtext={row.note}
            value={
              row.amount === null ? (
                <span className={childBenefitOutcomeText()}>{row.figure}</span>
              ) : (
                <Money size="lg" value={row.amount} />
              )
            }
          />
        ))}
      </div>
      <p
        className={childBenefitNote()}
        data-testid="child-benefit-not-checked"
        id="child-benefit-not-checked"
      >
        {CHILD_BENEFIT_TOOL.notChecked}
      </p>
      {estimate.charge === null ? (
        <p
          className={childBenefitNote()}
          data-testid="child-benefit-income-needed"
          id="child-benefit-income-needed"
        >
          {CHILD_BENEFIT.incomeNeeded}
        </p>
      ) : null}

      {ctaText === null ? null : (
        <Button className={childBenefitCta()} size="md" variant="primary" onClick={handleSave}>
          {ctaLabel(ctaText)} <Icon icon={ArrowRight} size="sm" />
        </Button>
      )}

      <CollapsibleDrawer title={CHILD_BENEFIT.working} variant="quiet">
        <div className={childBenefitNote()}>
          {childBenefitWorking(estimate, rules, "calculator").map((line) => (
            <p key={line}>{line}</p>
          ))}
          <p>
            <a
              className={childBenefitLink()}
              href={CHILD_BENEFIT.guidanceUrl}
              rel="noreferrer"
              target="_blank"
            >
              {CHILD_BENEFIT.guidance} {CHILD_BENEFIT_TOOL.newTab}
            </a>
          </p>
        </div>
      </CollapsibleDrawer>

      <ProjectionNotice lead={CHILD_BENEFIT_TOOL.noticeLead} />
      <LiveRegion
        debounceMs={1000}
        message={childBenefitToolAnnouncement(estimate)}
        visuallyHidden
      />
    </div>
  );

  return (
    <div className={childBenefitRoot()} data-testid="child-benefit-tool" id="child-benefit-tool">
      {embedded ? null : (
        <div className={childBenefitHeader()}>
          <h2 className={childBenefitTitle()}>{CHILD_BENEFIT_TOOL.title}</h2>
          <p className={childBenefitIntro()}>{CHILD_BENEFIT_TOOL.intro}</p>
        </div>
      )}

      <SimulatorSplitLayout
        content={content}
        contentLabel={CHILD_BENEFIT_TOOL.contentLabel}
        controls={controls}
        controlsLabel={CHILD_BENEFIT_TOOL.controlsLabel}
      />
    </div>
  );
};

export default ChildBenefitCalculator;
