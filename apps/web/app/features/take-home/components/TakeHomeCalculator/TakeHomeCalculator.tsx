import {
  HERO,
  missingFactsPrompt,
  STRIP,
  THIRD_CARD_LABELS,
  ZONE,
  zoneAnnouncement,
  zoneSummaryModified,
  zoneSummarySaved,
} from "@flump/copy/pay";
import {
  DEFAULT_PAY_CHANGE,
  getUkCalendarDate,
  getUkTaxYearContext,
  payChangeMin,
  selectPayChange,
  selectPayPage,
} from "@flump/finance-engine";
import { payFrequencyFromApi, selectPayDayFigures } from "@flump/finance-engine";
import {
  ButtonLink,
  ChangingFigure,
  DELTA_PANEL_COPY,
  HeroFigure,
  KpiCard,
  KpiStrip,
  ProjectionNotice,
  ScenarioZone,
  TaxRatesStatusBanner,
} from "@repo/ui";
import { useMemo, useState } from "react";
import type { FC } from "react";
import { Link, useInRouterContext } from "react-router";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useUserProfile } from "~/hooks/useUserProfile";
import type { UserProfile } from "~/hooks/useUserProfile";
import { isFeatureOn } from "~/utils/rollout";
import { ParentalLeavePlanner } from "../ParentalLeavePlanner/ParentalLeavePlanner";
import { PayChangeTool } from "../PayChangeTool/PayChangeTool";
import { PayDayFigures } from "../PayDayFigures/PayDayFigures";
import { TakeHomeBreakdown } from "../TakeHomeBreakdown/TakeHomeBreakdown";
import { calculatorRoot } from "./TakeHomeCalculator.styles";

const PROFILE_HREF = "/app/profile";
/** Salary, or outside the UK the typed take-home pay, is in the Profile page's pay section. */
const SALARY_HREF = "/app/profile#settings-age-and-pay";

export interface TakeHomeCalculatorProps {
  /** Saved salary before tax, a year; 0, null or undefined when none is saved. */
  initialSalary?: number | null;
  /**
   * The saved profile, as the page has it on its first render (the loader's row). Without it the
   * calculator reads the shared profile store, which the page fills only after its first render,
   * so the strip, breakdown and zone changed size once it arrived (phone audit P61).
   */
  profile?: UserProfile | null;
}

/**
 * Take-home page body: the estimated monthly take-home pay as the hero, tagged "Estimated" inside
 * it (owner ruling 2026-11-15: a calculator-style page leads with the answer it exists to give;
 * the tag's wording, owner 20 December 2026), the saved pay before tax and what comes off it in
 * the strip, every part of the pay behind one quiet "Show details", then one ScenarioZone holding
 * the one what-if, "Change your pay" (owner, 10 December 2026: the "next £1,000" chart and its
 * options left this page; 20 December 2026: so did the savings forecast hand-over and the link to
 * the pay rise calculator).
 */
export const TakeHomeCalculator: FC<TakeHomeCalculatorProps> = ({
  initialSalary,
  profile: savedProfile,
}) => {
  const { profile: rootProfile } = useUserProfile();
  // Loader data only (audit slice 8): the page's saved row, else the root loader's. Both reload
  // after a save, so the first render and later ones read the same figures (P61).
  const profile = savedProfile ?? rootProfile;
  const inRouter = useInRouterContext();
  const features = useRolloutFeatures();
  const [today] = useState(() => getUkCalendarDate(new Date()));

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

  const profileLink = (label: string, href = PROFILE_HREF) =>
    inRouter ? (
      <ButtonLink asChild>
        <Link to={href}>{label}</Link>
      </ButtonLink>
    ) : (
      <ButtonLink href={href}>{label}</ButtonLink>
    );

  const salaryCard = (
    <KpiCard
      key="salary"
      label={STRIP.salary}
      subtext={STRIP.salaryCaption}
      value={savedSalary > 0 ? savedSalary : null}
      valueFormat={{ fractionDigits: 0 }}
    />
  );

  // Outside the UK take-home pay is only ever typed: no salary, tax or deductions are asked for.
  if (state.kind === "noTakeHome") {
    return (
      <div className={calculatorRoot()}>
        <HeroFigure
          emptyAction={profileLink(HERO.addTakeHome, SALARY_HREF)}
          emptyPrompt={HERO.noTakeHome}
          label={HERO.label}
          value={undefined}
        />
      </div>
    );
  }
  // No estimate can be worked out, so the hero is the page's one setup prompt: with no salary it
  // asks for one; with a salary but other facts missing it says what to add, and the saved salary
  // shows beneath. No breakdown, no zone, never a £0 figure (P3, P12.2).
  if (state.kind === "noSalary") {
    return (
      <div className={calculatorRoot()}>
        <HeroFigure
          emptyAction={profileLink(HERO.addSalary, SALARY_HREF)}
          emptyPrompt={HERO.noSalary}
          label={HERO.label}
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
          emptyAction={missing ? profileLink(HERO.addDetails) : undefined}
          emptyPrompt={
            missing
              ? missingFactsPrompt(state.missingWords)
              : // Refused (Scottish rates not published for the year): the engine's one line.
                (state.notice ?? HERO.refusedFallback)
          }
          label={HERO.label}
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
    // what-if (it needs a salary to start from). Outside the UK they are never worked out, so the
    // figure stands alone with the link to change it.
    return (
      <div className={calculatorRoot()}>
        <HeroFigure
          label={HERO.label}
          subline={HERO.typed}
          value={state.monthly}
          valueFormat={{ fractionDigits: 0 }}
        />
        {page.worksOutPay ? (
          <KpiStrip
            emptyPrompt={{
              title: STRIP.typedPromptTitle,
              description: STRIP.typedPromptDescription,
              action: profileLink(HERO.addSalary, SALARY_HREF),
            }}
            items={[
              salaryCard,
              <KpiCard key="tax" label={STRIP.taxAndNi} value={null} />,
              <KpiCard key="pension" label={STRIP.pension} value={null} />,
            ]}
          />
        ) : (
          profileLink(HERO.changeTakeHome, SALARY_HREF)
        )}
      </div>
    );
  }

  const salary = savedSalary;
  const { loanLeftOutNotice, strip } = state;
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
      estimateLabel={DELTA_PANEL_COPY.takeHomeEstimateBadge}
      frameValue={(value) => <ChangingFigure>{value}</ChangingFigure>}
      label={HERO.label}
      subline={loanLeftOutNotice ?? HERO.workedOut}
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
      label={STRIP.payBeforeTax}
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
        label={STRIP.taxAndNi}
        value={strip.taxAndNationalInsurance}
        valueFormat={{ fractionDigits: 0 }}
        working={v.workings.secondCard}
      />
    ) : (
      <KpiCard
        id="take-home-income-tax"
        key="income-tax"
        label={STRIP.incomeTax}
        notSetLabel={STRIP.none}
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
        label={STRIP.nationalInsurance}
        notSetLabel={STRIP.none}
        value={strip.nationalInsurance}
        valueFormat={{ fractionDigits: 0 }}
        working={v.workings.thirdCard}
      />
    );

  // Under the breakdown's table, for pay that is not monthly: what one pay day brings (owner,
  // 20 December 2026: the share not taken home, pay after pension, the estimate note and the
  // assumption lines left the details).
  const details = (
    <PayDayFigures figures={selectPayDayFigures(page.takeHome, payFrequencyFromApi(profile))} />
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
        announcement={changeModified ? zoneAnnouncement(monthly) : undefined}
        collapsible
        id="scenario-zone"
        isModified={changeModified}
        // The page's one notice sits after the zone, so it shows while the zone is closed too.
        showNotice={false}
        intro={ZONE.introBothWays}
        showLabel={ZONE.show}
        summary={
          changeModified && monthly !== 0
            ? zoneSummaryModified(change, monthly)
            : zoneSummarySaved(salary)
        }
        title={ZONE.title}
        onReset={resetScenario}
      >
        <PayChangeTool
          change={change}
          min={payChangeMin(salary)}
          payChange={payChange}
          onChangeChange={setChange}
        />
      </ScenarioZone>

      {/* Off until it has been reviewed, so unknown flags (null) count as off here. The flag is
          never on outside the UK (UK_ONLY_FEATURES), where this page has no worked-out pay. */}
      {features?.includes("parentalLeave") ? (
        <ParentalLeavePlanner
          goalsOpen={isFeatureOn(features, "savingsGoals")}
          page={page}
          today={today}
        />
      ) : null}

      {/* The hero's tag reads "Estimated" (owner, 20 Dec 2026), so the full unverified sentence
          and "Guidance, not advice." stay on the page whether or not the zone is open (R6). */}
      <ProjectionNotice lead={DELTA_PANEL_COPY.unverifiedBanner} />
    </div>
  );
};
