import {
  DEFAULT_PAY_CHANGE,
  getUkTaxYearContext,
  payChangeMin,
  selectPayChange,
  selectPayPage,
} from "@flump/finance-engine";
import type { PayThirdCard } from "@flump/finance-engine";
import { payFrequencyOrMonthly, selectPayDayFigures } from "@flump/finance-engine";
import {
  ButtonLink,
  DELTA_PANEL_COPY,
  HeroFigure,
  KpiCard,
  KpiStrip,
  Money,
  ProjectionNotice,
  ScenarioZone,
  TaxRatesStatusBanner,
} from "@repo/ui";
import { useMemo, useState } from "react";
import type { FC } from "react";
import { Link, useInRouterContext } from "react-router";
import { TaxEstimateNote } from "~/components/tax/TaxEstimateNote/TaxEstimateNote";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { useUserProfile } from "~/hooks/useUserProfile";
import type { UserProfile } from "~/hooks/useUserProfile";
import { PayChangeTool } from "../PayChangeTool/PayChangeTool";
import { PayDayFigures } from "../PayDayFigures/PayDayFigures";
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

/** The pay rise calculator: every other salary, bonus and pension option, with its chart. */
const CALCULATOR_HREF = "/tools/uk-pay-rise-take-home-calculator";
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
 * then one ScenarioZone holding the one what-if, "Change your pay" (owner, 10 December 2026: the
 * "next £1,000" chart and its options left this page; the pay rise calculator keeps them).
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
  const { savedSalary, state } = page;

  const [change, setChange] = useState<number>(DEFAULT_PAY_CHANGE);
  const payChange = useMemo(() => selectPayChange(page, change), [page, change]);
  const monthly = payChange?.monthly ?? 0;

  const changeModified = change !== DEFAULT_PAY_CHANGE;
  const resetScenario = () => setChange(DEFAULT_PAY_CHANGE);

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

      <PayDayFigures
        figures={selectPayDayFigures(
          page.takeHome,
          payFrequencyOrMonthly(profile?.payFrequency),
          savedSalary > 0 ? savedSalary : null,
        )}
      />

      {/* Pay before tax, then the two parts that come off it: the first card less the other two is
          the hero, so the strip explains itself. */}
      <KpiStrip items={[payBeforeTaxCard, secondCard, thirdCard]} />

      <TakeHomeBreakdown details={details} parts={parts} />

      <ScenarioZone
        announcement={
          changeModified
            ? monthly < 0
              ? `estimated change in take-home pay: ${formatCurrency(-monthly)} a month less`
              : monthly > 0
                ? `estimated change in take-home pay: ${formatCurrency(monthly)} a month more`
                : "estimated change in take-home pay: £0 a month"
            : undefined
        }
        collapsible
        id="scenario-zone"
        isModified={changeModified}
        notice={<ProjectionNotice lead={DELTA_PANEL_COPY.unverifiedBanner} />}
        intro="Thinking about a new job, a pay rise or a change in hours? See how your take-home pay would change."
        showLabel="Show estimate: change your pay"
        summary={
          changeModified && monthly !== 0
            ? change > 0
              ? `Your illustration: a ${formatCurrency(change)} pay rise adds an estimated ${formatCurrency(monthly)} a month to your take-home pay.`
              : `Your illustration: ${formatCurrency(-change)} less pay a year takes an estimated ${formatCurrency(-monthly)} a month off your take-home pay.`
            : `Starting from your saved salary of ${formatCurrency(salary)} a year and your take-home pay above.`
        }
        title="Estimate a change"
        onReset={resetScenario}
      >
        <PayChangeTool
          change={change}
          min={payChangeMin(salary)}
          payChange={payChange}
          onChangeChange={setChange}
          onTryInSavings={onApplyIncrease}
        />
        {profileLink(
          "Try other salaries, bonuses and pensions in the pay rise calculator",
          "link",
          CALCULATOR_HREF,
        )}
      </ScenarioZone>
    </div>
  );
};
