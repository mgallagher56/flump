import { STUDENT_LOAN_PLANS, TAX_TRAP_REGIONS } from "@flump/copy/calculators";
import {
  STUDENT_LOAN_PAYMENT_LINES,
  STUDENT_LOAN_PENSION,
  STUDENT_LOAN_PENSION_ENTRY,
  STUDENT_LOAN_PENSION_LINES,
  studentLoanPensionAnnouncement,
  studentLoanPensionNotice,
  studentLoanPensionRows,
  studentLoanPensionWorking,
} from "@flump/copy/studentLoanPension";
import { persistOnboardingSeed } from "@flump/finance-engine";
import type { OnboardingSeedPayload } from "@flump/finance-engine";
import {
  STUDENT_LOAN_PENSION_EXAMPLE,
  STUDENT_LOAN_PENSION_LIMITS,
  studentLoanPensionTool,
} from "@flump/finance-engine/calculators";
import type {
  StudentLoanPensionInput,
  StudentLoanToolPlan,
} from "@flump/finance-engine/calculators";
import { ArrowRight } from "lucide-react";
import type { FC } from "react";
import { useId, useMemo, useState } from "react";
import { ProjectionNotice } from "../../patterns/ProjectionNotice/ProjectionNotice";
import { SimulatorSplitLayout } from "../../patterns/SimulatorSplitLayout/SimulatorSplitLayout";
import { asAtTaxYear, DELTA_PANEL_COPY } from "../../patterns/TakeHomeDeltaPanel/copy";
import { TaxRatesStatusBanner } from "../../patterns/TaxRatesStatusBanner/TaxRatesStatusBanner";
import { Button } from "../../primitives/Button/Button";
import { CollapsibleDrawer } from "../../primitives/CollapsibleDrawer/CollapsibleDrawer";
import { DataList } from "../../primitives/DataList/DataList";
import { FormField } from "../../primitives/FormField/FormField";
import { Icon } from "../../primitives/Icon/Icon";
import { KpiCard } from "../../primitives/KpiCard/KpiCard";
import { LiveRegion } from "../../primitives/LiveRegion/LiveRegion";
import { Money } from "../../primitives/Money/Money";
import { Select } from "../../primitives/Select/Select";
import { SliderField } from "../../primitives/SliderField/SliderField";
import { StatusBadge } from "../../primitives/StatusBadge/StatusBadge";
import { Switch } from "../../primitives/Switch/Switch";
import { ctaLabel } from "../ctaLabel";
import {
  loanPensionBadges,
  loanPensionContent,
  loanPensionControls,
  loanPensionCta,
  loanPensionHeader,
  loanPensionIntro,
  loanPensionNote,
  loanPensionOutcome,
  loanPensionRoot,
  loanPensionSide,
  loanPensionSides,
  loanPensionSideTitle,
  loanPensionTitle,
} from "./StudentLoanPensionCalculator.styles";

export const STUDENT_LOAN_PENSION_DEFAULT_CTA = "Continue to sign up";

const REGIONS = [
  { value: "ENGLAND_NI_WALES", label: TAX_TRAP_REGIONS.ENGLAND_NI_WALES },
  { value: "SCOTLAND", label: TAX_TRAP_REGIONS.SCOTLAND },
] as const;

/** The option a select holds, typed. Undefined for a value that is not one of them. */
const picked = <T extends string>(options: ReadonlyArray<{ value: T }>, value: string) =>
  options.find((option) => option.value === value)?.value;

export interface StudentLoanPensionCalculatorProps {
  onSaveAndContinue?: (payload: OnboardingSeedPayload) => void;
  ctaText?: string | null;
  /** When false, nothing is written to the onboarding seed in local storage. Default true. */
  persistSeed?: boolean;
  /** Starting values (examples, not anyone's saved figures). */
  initialValues?: Partial<StudentLoanPensionInput>;
  /** Inside a tool page that already shows the title and description: hide this calculator's own title and intro. */
  embedded?: boolean;
  /** The date the tax year is read from. Defaults to today; tests and stories pass one. */
  now?: Date;
}

/**
 * Public tool, closed until `STUDENT_LOAN_PENSION_SWITCH` opens it: the same drop in take-home pay
 * over one tax year, as an extra student loan payment and as a pension contribution by salary
 * sacrifice. Both sides have the same rows, order and style, with no winner, difference or total
 * (advice policy R1). Figures are the engine's `studentLoanPensionTool`; words are
 * `@flump/copy/studentLoanPension`, shared with the phone. Nothing typed is saved or sent.
 */
export const StudentLoanPensionCalculator: FC<StudentLoanPensionCalculatorProps> = ({
  onSaveAndContinue,
  ctaText = STUDENT_LOAN_PENSION_DEFAULT_CTA,
  persistSeed = true,
  initialValues,
  embedded = false,
  now,
}) => {
  const headingId = useId();
  const SideHeading = embedded ? "h2" : "h3";
  const [values, setValues] = useState<StudentLoanPensionInput>(() => ({
    ...STUDENT_LOAN_PENSION_EXAMPLE,
    ...initialValues,
  }));
  const set = (change: Partial<StudentLoanPensionInput>) =>
    setValues((was) => ({ ...was, ...change }));

  const nowTime = now?.getTime();
  const { year, banner, state } = useMemo(
    () => studentLoanPensionTool(values, nowTime === undefined ? undefined : new Date(nowTime)),
    [values, nowTime],
  );

  const handleSave = () => {
    const payload: OnboardingSeedPayload = {
      inferredModules: ["tax", "debt", "pension"],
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
    <div className={loanPensionControls()}>
      <FormField label={STUDENT_LOAN_PENSION.plan}>
        {(field) => (
          <Select
            aria-describedby={field.describedBy}
            id={field.id}
            options={STUDENT_LOAN_PLANS}
            value={values.plan}
            onChange={(event) =>
              set({ plan: picked(STUDENT_LOAN_PLANS, event.target.value) ?? values.plan })
            }
          />
        )}
      </FormField>
      {values.plan === "postgrad" ? null : (
        <Switch
          checked={values.alsoPostgrad}
          label={STUDENT_LOAN_PENSION.alsoPostgrad}
          onChange={(event) => set({ alsoPostgrad: event.target.checked })}
        />
      )}
      {/* A blank figure is not £0: there is no estimate until it is typed. */}
      <SliderField
        format="currency"
        label={STUDENT_LOAN_PENSION.salary}
        {...STUDENT_LOAN_PENSION_LIMITS.salary}
        value={values.salary}
        onChange={(salary) => set({ salary })}
        onClear={() => set({ salary: null })}
      />
      <SliderField
        format="currency"
        label={STUDENT_LOAN_PENSION.balance}
        {...STUDENT_LOAN_PENSION_LIMITS.balance}
        value={values.balance}
        onChange={(balance) => set({ balance })}
        onClear={() => set({ balance: null })}
      />
      <SliderField
        format="currency"
        label={STUDENT_LOAN_PENSION.monthly}
        {...STUDENT_LOAN_PENSION_LIMITS.monthly}
        value={values.monthly}
        onChange={(monthly) => set({ monthly })}
        onClear={() => set({ monthly: null })}
      />
      <FormField label={STUDENT_LOAN_PENSION.region}>
        {(field) => (
          <Select
            aria-describedby={field.describedBy}
            id={field.id}
            options={REGIONS}
            value={values.region}
            onChange={(event) =>
              set({ region: picked(REGIONS, event.target.value) ?? values.region })
            }
          />
        )}
      </FormField>
    </div>
  );

  const cta =
    ctaText === null ? null : (
      <Button className={loanPensionCta()} size="md" variant="primary" onClick={handleSave}>
        {ctaLabel(ctaText)} <Icon icon={ArrowRight} size="sm" />
      </Button>
    );

  const sides = [
    { id: "loan", title: STUDENT_LOAN_PENSION.loan, lines: STUDENT_LOAN_PAYMENT_LINES },
    { id: "pension", title: STUDENT_LOAN_PENSION.pension, lines: STUDENT_LOAN_PENSION_LINES },
  ] as const;
  const rows = state.kind === "estimate" ? studentLoanPensionRows(state) : [];

  const results =
    state.kind === "estimate" ? (
      <>
        <div className={loanPensionOutcome()} data-density="compact">
          <KpiCard
            label={STUDENT_LOAN_PENSION.lessTakeHome}
            subtext={STUDENT_LOAN_PENSION.lessTakeHomeNote}
            value={<Money size="lg" value={state.loan.lessTakeHome} />}
          />
        </div>
        {/* The same rows in the same order and style on each side, as the phone's two lists. */}
        <div className={loanPensionSides()}>
          {sides.map((side) => (
            <div key={side.id} className={loanPensionSide()}>
              <SideHeading className={loanPensionSideTitle()} id={`${headingId}-${side.id}`}>
                {side.title}
              </SideHeading>
              <DataList
                items={rows.map((row) => ({
                  id: row.id,
                  label: row.label,
                  valueDisplay: row[side.id],
                }))}
                labelledBy={`${headingId}-${side.id}`}
              />
              <div className={loanPensionNote()}>
                {side.lines.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
            </div>
          ))}
        </div>
        {cta}
        <CollapsibleDrawer title={STUDENT_LOAN_PENSION.working} variant="quiet">
          <div className={loanPensionNote()}>
            {studentLoanPensionWorking(state).map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        </CollapsibleDrawer>
        <ProjectionNotice lead={state.unverified ? DELTA_PANEL_COPY.unverifiedBanner : undefined} />
      </>
    ) : (
      <>
        <p
          className={loanPensionNote()}
          data-testid="student-loan-pension-notice"
          id="student-loan-pension-notice"
        >
          {studentLoanPensionNotice(state)}
        </p>
        {cta}
      </>
    );

  const content = (
    <div className={loanPensionContent()}>
      <div className={loanPensionBadges()}>
        <StatusBadge variant="neutral">{asAtTaxYear(year)}</StatusBadge>
      </div>
      {/* Only for a fallback or provisional year, so a normal year still shows one notice. */}
      {banner.show && state.kind === "estimate" ? (
        <TaxRatesStatusBanner
          calendarYear={banner.calendarYear}
          isFallback={banner.isFallback}
          kind={banner.kind}
          ratesYear={year}
        />
      ) : null}
      {results}
      <LiveRegion
        debounceMs={1000}
        message={studentLoanPensionAnnouncement(state)}
        visuallyHidden
      />
    </div>
  );

  return (
    <div
      className={loanPensionRoot()}
      data-testid="student-loan-pension-tool"
      id="student-loan-pension-tool"
    >
      {embedded ? null : (
        <div className={loanPensionHeader()}>
          <h2 className={loanPensionTitle()}>{STUDENT_LOAN_PENSION_ENTRY.title}</h2>
          <p className={loanPensionIntro()}>{STUDENT_LOAN_PENSION_ENTRY.description}</p>
        </div>
      )}
      <SimulatorSplitLayout
        content={content}
        contentLabel={STUDENT_LOAN_PENSION.contentLabel}
        controls={controls}
        controlsLabel={STUDENT_LOAN_PENSION.controlsLabel}
      />
    </div>
  );
};

export default StudentLoanPensionCalculator;
