import {
  DEFAULT_RAISE,
  getUkTaxYearContext,
  selectPayPage,
  selectPayRise,
} from "@flump/finance-engine";
import type { PayThirdCard } from "@flump/finance-engine";
import {
  ButtonLink,
  DELTA_PANEL_COPY,
  EXPLORER_COPY,
  HeroFigure,
  KpiCard,
  KpiStrip,
  Money,
  ProjectionNotice,
  ScenarioZone,
  Tabs,
  TaxRatesStatusBanner,
} from "@repo/ui";
import { useMemo, useState } from "react";
import type { FC } from "react";
import { Link, useInRouterContext } from "react-router";
import { TaxEstimateNote } from "~/components/tax/TaxEstimateNote/TaxEstimateNote";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { useUserProfile } from "~/hooks/useUserProfile";
import type { UserProfile } from "~/hooks/useUserProfile";
import { NextPoundExplorer, useNextPoundScenario } from "../NextPoundExplorer/NextPoundExplorer";
import { PayRiseTool } from "../PayRiseTool/PayRiseTool";
import { TakeHomeBreakdown } from "../TakeHomeBreakdown/TakeHomeBreakdown";
import {
  calculatorRoot,
  detailHint,
  detailItem,
  detailLabel,
  detailList,
  detailNote,
  detailValue,
  zoneLink,
} from "./TakeHomeCalculator.styles";

const TOOLS = [
  { value: "pay-rise", label: "A pay rise" },
  { value: "next-pound", label: EXPLORER_COPY.tabNextThousand },
];
const PROFILE_HREF = "/app/profile";
/** Salary lives in the age and pay section of the Profile page. */
const SALARY_HREF = "/app/profile#settings-age-and-pay";

/** The strip's third card, by the deductions it holds (the engine's choice). */
const THIRD_CARD_LABELS: Record<PayThirdCard, string> = {
  pensionAndStudentLoan: "Pension and student loan",
  pension: "Pension",
  studentLoan: "Student loan",
};

/** en-GB whole-number percentage, e.g. 0.234 to "23%". */
const percentFormat = new Intl.NumberFormat("en-GB", {
  style: "percent",
  maximumFractionDigits: 0,
});

export interface TakeHomeCalculatorProps {
  /** Saved salary before tax, a year; 0, null or undefined when none is saved. */
  initialSalary?: number | null;
  /**
   * The saved profile, as the page has it on its first render (the loader's row). Without it the
   * calculator reads the shared profile store, which the page fills only after its first render,
   * so the strip, breakdown and zone changed size once it arrived (phone audit P61).
   */
  profile?: UserProfile | null;
  onApplyIncrease: (monthlyIncrease: number) => void;
}

/**
 * Take-home page body: the estimated monthly take-home pay as the hero, labelled "Unverified
 * estimate" inside it (owner ruling 2026-11-15: a calculator-style page leads with the answer it
 * exists to give), the saved pay before tax and what comes off it in the strip, every part of the
 * pay behind one quiet "Show details",
 * then one ScenarioZone holding the what-ifs ("A pay rise", "The next £1,000").
 */
export const TakeHomeCalculator: FC<TakeHomeCalculatorProps> = ({
  initialSalary,
  profile: savedProfile,
  onApplyIncrease,
}) => {
  const { profile: rootProfile } = useUserProfile();
  // Loader data only (audit slice 8): the page's saved row, else the root loader's. Both reload
  // after a save, so the first render and later ones read the same figures (P61).
  const profile = savedProfile ?? rootProfile;
  const { formatCurrency } = useFormatCurrency();
  const inRouter = useInRouterContext();

  // One decision about which rates apply today. When the calendar is past the latest supported
  // year the banner says "Using {ratesYear} rates"; there is no silent fallback.
  const ratesContext = useMemo(() => getUkTaxYearContext(), []);
  const taxYear = ratesContext.ratesYear;

  // Saved figures only: the engine's page, over the one take-home selector every signed-in
  // figure uses. Which state shows, the strip's cards and every sum come from it.
  const page = useMemo(
    () => selectPayPage({ profile, annualSalary: initialSalary, taxYear }),
    [profile, initialSalary, taxYear],
  );
  const { facts, savedSalary, state } = page;

  const [salaryIncrease, setSalaryIncrease] = useState<number>(DEFAULT_RAISE);
  const [tool, setTool] = useState("pay-rise");

  const monthlyIncrease = useMemo(
    () => selectPayRise(page, salaryIncrease),
    [page, salaryIncrease],
  );

  // "The next £1,000" starts from the same saved figures and resets with the zone.
  const nextPound = useNextPoundScenario({
    salary: savedSalary,
    taxRegion: profile?.taxRegion,
    studentLoanPlans: profile?.studentLoanPlans,
    studentLoanPlan: profile?.studentLoanPlan,
    // The same value selectTakeHome uses: salary sacrifice is a payroll arrangement, so it is off
    // for self-employed people, and the explorer starts from the same take-home as the KPI.
    isSalarySacrifice:
      facts.employmentType === "self-employed" ? false : facts.isSalarySacrifice === true,
    pensionPercent: facts.pensionPercent ?? 0,
    taxYear,
  });

  const payRiseModified = salaryIncrease !== DEFAULT_RAISE;
  const resetScenario = () => {
    nextPound.reset();
    setSalaryIncrease(DEFAULT_RAISE);
  };

  const profileLink = (label: string, variant: "primary" | "link", href = PROFILE_HREF) =>
    variant === "primary" ? (
      inRouter ? (
        <ButtonLink asChild>
          <Link to={href}>{label}</Link>
        </ButtonLink>
      ) : (
        <ButtonLink href={href}>{label}</ButtonLink>
      )
    ) : inRouter ? (
      <Link className={zoneLink()} to={href}>
        {label}
      </Link>
    ) : (
      <a className={zoneLink()} href={href}>
        {label}
      </a>
    );

  const heroLabel = "Monthly take-home pay";
  const salaryCard = (
    <KpiCard
      key="salary"
      label="Salary before tax"
      subtext="A year"
      value={savedSalary > 0 ? savedSalary : null}
      valueFormat={{ fractionDigits: 0 }}
    />
  );

  // No estimate can be worked out, so the hero is the page's one setup prompt: with no salary it
  // asks for one; with a salary but other facts missing it says what to add, and the saved salary
  // shows beneath. No breakdown, no zone, never a £0 figure (P3, P12.2).
  if (state.kind === "noSalary") {
    return (
      <div className={calculatorRoot()}>
        <HeroFigure
          emptyAction={profileLink("Add salary", "primary", SALARY_HREF)}
          emptyPrompt="Add your salary before tax to see an estimate of your take-home pay."
          label={heroLabel}
          value={undefined}
        />
      </div>
    );
  }
  if (state.kind === "missingFacts" || state.kind === "refused") {
    const missing = state.kind === "missingFacts";
    return (
      <div className={calculatorRoot()}>
        <HeroFigure
          emptyAction={missing ? profileLink("Add your details", "primary") : undefined}
          emptyPrompt={
            missing
              ? `Add your ${state.missingWords} to see an estimate of your take-home pay.`
              : // Refused (Scottish rates not published for the year): the engine's one line.
                (state.notice ?? "Take-home pay cannot be worked out for this tax year yet.")
          }
          label={heroLabel}
          value={undefined}
        />
        <KpiStrip items={[salaryCard]} />
      </div>
    );
  }

  if (state.kind === "typed") {
    // No salary saved, but a take-home typed as net pay (owner decision 2 option A): that figure
    // is the hero as entered, not an estimate. Tax, National Insurance and pension need pay before
    // tax, so they are "Not set" behind one prompt to add the salary, and there is no pay-rise
    // what-if (it needs a salary to start from).
    return (
      <div className={calculatorRoot()}>
        <HeroFigure
          label={heroLabel}
          subline="The take-home pay you entered"
          value={state.monthly}
          valueFormat={{ fractionDigits: 0 }}
        />
        <KpiStrip
          emptyPrompt={{
            title: "Add your salary before tax to see what comes off your pay",
            description: "Income Tax, National Insurance and pension are worked out from it.",
            action: profileLink("Add salary", "primary", SALARY_HREF),
          }}
          items={[
            salaryCard,
            <KpiCard key="tax" label="Tax and National Insurance" value={null} />,
            <KpiCard key="pension" label="Pension" value={null} />,
          ]}
        />
      </div>
    );
  }

  const salary = savedSalary;
  const { loanLeftOutNotice, otherAssumptions, payAfterPension, shareNotTakenHome, strip } = state;
  const v = state.takeHome;
  // The engine's own monthly parts and card totals, from the same call as the workings (Law 16):
  // nothing is re-worked or added up here, pay before tax and the details table included.
  const parts = v.monthlyParts;

  // The hero is the answer: the estimated monthly take-home pay, marked as an estimate inside the
  // hero. The strip is the saved pay before tax, a month, then what comes off in two cards, so
  // the strip's first card less the other two is the hero (to within the pound or two of rounding
  // that `monthlyPayParts` moves into the largest part). With no pension or student loan the
  // second and third are Income Tax and National Insurance, so the strip stays three cards; a
  // part that is nothing reads "None", never £0.
  const takeHomeHero = (
    <HeroFigure
      estimateLabel={DELTA_PANEL_COPY.unverifiedBadge}
      label={heroLabel}
      subline={loanLeftOutNotice ?? "After tax and deductions"}
      value={parts.takeHome}
      valueFormat={{ fractionDigits: 0 }}
      working={v.workings.takeHome}
      workingId="take-home-pay-working"
    />
  );
  const payBeforeTaxCard = (
    <KpiCard
      id="take-home-pay-before-tax"
      key="pay-before-tax"
      label="Monthly pay before tax"
      subtext="Your saved salary, a month"
      value={v.workings.payBeforeTax.total ?? null}
      valueFormat={{ fractionDigits: 0 }}
      working={v.workings.payBeforeTax}
    />
  );
  const secondCard =
    strip.kind === "taxAndNiThenDeductions" ? (
      <KpiCard
        id="take-home-tax-and-ni"
        key="tax"
        label="Tax and National Insurance"
        value={strip.taxAndNationalInsurance}
        valueFormat={{ fractionDigits: 0 }}
        working={v.workings.secondCard}
      />
    ) : (
      <KpiCard
        id="take-home-income-tax"
        key="income-tax"
        label="Income Tax"
        notSetLabel="None"
        value={strip.incomeTax}
        valueFormat={{ fractionDigits: 0 }}
        working={v.workings.secondCard}
      />
    );
  const thirdCard =
    strip.kind === "taxAndNiThenDeductions" ? (
      <KpiCard
        id="take-home-pension-and-loan"
        key="pension"
        label={THIRD_CARD_LABELS[strip.thirdCard]}
        value={strip.deductions}
        valueFormat={{ fractionDigits: 0 }}
        working={v.workings.thirdCard}
      />
    ) : (
      <KpiCard
        id="take-home-ni"
        key="ni"
        label="National Insurance"
        notSetLabel="None"
        value={strip.nationalInsurance}
        valueFormat={{ fractionDigits: 0 }}
        working={v.workings.thirdCard}
      />
    );

  // Content for the breakdown's one quiet "Show details" disclosure, under its table.
  const details = (
    <>
      <dl className={detailList()}>
        <div className={detailItem()}>
          <dt className={detailLabel()}>Share of pay not taken home</dt>
          <dd className={detailValue()}>{percentFormat.format(shareNotTakenHome)}</dd>
          <dd className={detailHint()}>
            Tax, National Insurance, pension and student loan as a share of pay before tax
          </dd>
        </div>
        <div className={detailItem()}>
          <dt className={detailLabel()}>Pay after pension, before tax</dt>
          <dd className={detailValue()}>
            <Money size="md" value={payAfterPension} />
          </dd>
          <dd className={detailHint()}>Your salary before tax, less your pension contribution</dd>
        </div>
      </dl>
      <TaxEstimateNote className={detailNote()} taxYear={taxYear} />
      {otherAssumptions.map((a) => (
        <p key={a} className={detailNote()}>
          {a}
        </p>
      ))}
    </>
  );

  return (
    <div className={calculatorRoot()}>
      <TaxRatesStatusBanner {...ratesContext} />

      {takeHomeHero}

      {/* Pay before tax, then the two parts that come off it: the first card less the other two is
          the hero, so the strip explains itself. */}
      <KpiStrip items={[payBeforeTaxCard, secondCard, thirdCard]} />

      <TakeHomeBreakdown details={details} parts={parts} />

      <ScenarioZone
        announcement={
          payRiseModified && tool === "pay-rise"
            ? `estimated change in take-home pay ${formatCurrency(monthlyIncrease)} a month`
            : undefined
        }
        collapsible
        id="scenario-zone"
        isModified={payRiseModified || nextPound.isModified}
        notice={<ProjectionNotice lead={DELTA_PANEL_COPY.unverifiedBanner} />}
        intro="Thinking about a new job, a promotion or a pay rise? See what your take-home pay would be."
        showLabel="Show estimate: change your pay"
        summary={
          payRiseModified && monthlyIncrease > 0
            ? `Your illustration: a ${formatCurrency(salaryIncrease)} pay rise adds an estimated ${formatCurrency(monthlyIncrease)} a month to your take-home pay.`
            : `Starting from your saved salary of ${formatCurrency(salary)} a year and your take-home pay above.`
        }
        title="Estimate a change"
        onReset={resetScenario}
      >
        {/* Real tab panels; only the active one is mounted, so the explorer's curve is not worked out until opened. */}
        <Tabs
          aria-label={EXPLORER_COPY.tabsLabel}
          items={TOOLS}
          size="sm"
          value={tool}
          onValueChange={setTool}
        >
          <Tabs.Panel value="pay-rise">
            <PayRiseTool
              monthlyIncrease={monthlyIncrease}
              salaryIncrease={salaryIncrease}
              onApplyIncrease={onApplyIncrease}
              onSalaryIncreaseChange={setSalaryIncrease}
            />
          </Tabs.Panel>
          <Tabs.Panel value="next-pound">
            <NextPoundExplorer scenario={nextPound} unverifiedInPageNotice />
          </Tabs.Panel>
        </Tabs>
      </ScenarioZone>
    </div>
  );
};
