import { TriangleAlert } from "@flump/icons/web";
import { Button, Heading, Icon, ProjectionNotice, StatusBadge } from "@repo/ui";
import { ArrowLeft } from "lucide-react";
import type { FC } from "react";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import type { EnabledKey } from "~/utils/pageConfig";
import { birthYearFromAge } from "../../age";
import type { OnboardingSummary } from "../../deriveOnboardingSummary";
import { MODULE_LABELS } from "../../inferModules";
import { ownsHome, STEP_IDS, STEP_LABELS } from "../../types";
import type { HousingStatus, OnboardingValues, StepId } from "../../types";
import type { FinishDestination, FinishSaveState } from "../../useFinishOnboarding";
import type { StepOutcome } from "../../useOnboardingForm";
import { LiveSummaryBar } from "../LiveSummaryBar/LiveSummaryBar";
import { finishSummaryRecipe } from "./FinishSummary.styles";

export interface FinishSummaryProps {
  values: OnboardingValues;
  summary: OnboardingSummary;
  modules: Array<EnabledKey>;
  isSubmitting: boolean;
  /** Saves everything, then opens the dashboard or, for "budget", the budget page's wizard. */
  onFinish: (destination?: FinishDestination) => void;
  onBack: () => void;
  /** Jump to a step (counting from 1) to add or change something. */
  onEdit: (step: number) => void;
  /**
   * "Edit you and income" when something Finish needs is missing. Defaults to `onEdit(1)`; the
   * flow passes a handler that also marks the missing fields.
   */
  onFixMissing?: () => void;
  /** The last Finish error, repeated beside the Finish button. */
  error?: string | null;
  /** What the account holds after the last attempt; drives the saved note. */
  saveState?: FinishSaveState;
  /**
   * How each step was left, as the stepper shows it. A skipped step with nothing entered reads
   * "Skipped" rather than "Nothing added yet".
   */
  stepStates?: Partial<Record<StepId, StepOutcome>>;
  /**
   * The steps shown, in order (all of them unless a rollout area is not open yet). A step left out
   * has no group here, and each Edit goes to its step's number among these.
   */
  steps?: ReadonlyArray<StepId>;
  /** False while Budget is not open yet (rollout flags): no "Finish and add common budget items". */
  budgetOpen?: boolean;
  /** False outside the UK: no student loan row, and the savings row names no ISA. */
  ukRules?: boolean;
}

const REGIONS: Record<string, string> = {
  ENGLAND: "England",
  WALES: "Wales",
  SCOTLAND: "Scotland",
  NORTHERN_IRELAND: "Northern Ireland",
};
const HOUSING: Record<HousingStatus, string> = {
  renting: "Renting",
  mortgage: "Paying a mortgage",
  own_outright: "Own with no mortgage",
  living_with_family: "Living with family or friends",
};
/** The monthly housing amount's label per answer. Own with no mortgage has no such row. */
const HOUSING_COST_LABEL: Partial<Record<HousingStatus, string>> = {
  renting: "Monthly rent",
  mortgage: "Monthly mortgage payment",
  living_with_family: "What you pay each month",
};
const EMPLOYMENT: Record<OnboardingValues["employmentType"], string> = {
  employed: "Employed",
  "self-employed": "Self-employed",
};
const STUDENT_LOANS: Record<string, string> = {
  NONE: "None",
  PLAN_1: "Plan 1",
  PLAN_2: "Plan 2",
  PLAN_4: "Plan 4 (Scotland)",
  PLAN_5: "Plan 5",
  POSTGRAD: "Postgraduate loan",
};
const percent = new Intl.NumberFormat("en-GB", { style: "percent", maximumFractionDigits: 1 });

export const FINISH_LABEL = "Finish and open dashboard";
export const FINISH_TO_BUDGET_LABEL = "Finish and add common budget items";

export const SECTIONS_TITLE = "Sections we have set up for you";
export const NOTHING_ADDED = "Nothing added yet.";
export const SKIPPED = "Skipped";

export const SAVED_NOTES: Record<FinishSaveState, string> = {
  idle: "Held in this browser tab until you finish. Nothing is saved to your account yet.",
  partial:
    'Some of your details are saved. Select "Finish and open dashboard" again to save the rest.',
  unconfirmed:
    'We could not confirm your details were saved. They are still in this browser tab. Select "Finish and open dashboard" again.',
};

type Row = [label: string, value: string];

/** Only the rows the person actually entered: no "Not set" or "Not applicable" rows. */
const entered = (rows: Array<Row | null>): Array<Row> =>
  rows.filter((row): row is Row => row !== null);

export const FinishSummary: FC<FinishSummaryProps> = ({
  values,
  summary,
  modules,
  isSubmitting,
  onFinish,
  onBack,
  onEdit,
  onFixMissing,
  error = null,
  saveState = "idle",
  stepStates = {},
  steps = STEP_IDS,
  budgetOpen = true,
  ukRules = true,
}) => {
  const classes = finishSummaryRecipe();
  const { formatCurrency } = useFormatCurrency();
  // Only a gross salary is taxed by region; a typed take-home needs no assumption.
  const assumingRegion = values.taxRegion === null && values.incomeMode === "gross";
  const money = (label: string, v: number | null): Row | null =>
    v === null ? null : [label, formatCurrency(v)];
  const monthly = (label: string, v: number | null): Row | null =>
    v === null ? null : [label, `${formatCurrency(v)} a month`];
  const status = values.housingStatus;
  const housingCostLabel = status ? HOUSING_COST_LABEL[status] : undefined;

  const allGroups: Array<{ id: StepId; title: string; rows: Array<Row> }> = [
    {
      id: "income",
      title: STEP_LABELS.income,
      rows: entered([
        values.incomeMode === "gross"
          ? money("Yearly salary before tax", values.grossSalary)
          : monthly("Monthly take-home pay", values.monthlyTakeHome),
        ["How you earn", EMPLOYMENT[values.employmentType]],
        values.taxRegion
          ? ["Where you pay tax", REGIONS[values.taxRegion] ?? values.taxRegion]
          : null,
        // An age that cannot be saved is left out, matching what Finish stores.
        birthYearFromAge(values.age) === undefined ? null : ["Age", String(values.age)],
        ukRules
          ? ["Student loan plan", STUDENT_LOANS[values.studentLoanPlan] ?? values.studentLoanPlan]
          : null,
      ]),
    },
    {
      id: "housing",
      title: STEP_LABELS.housing,
      rows: entered([
        status ? ["Housing", HOUSING[status]] : null,
        housingCostLabel ? monthly(housingCostLabel, values.monthlyHousingCost) : null,
        ownsHome(status) ? money("What your home is worth", values.propertyValue) : null,
        status === "mortgage" ? money("Mortgage left to pay", values.mortgageBalance) : null,
        monthly("Other monthly spending", values.monthlyOtherOutgoings),
      ]),
    },
    {
      id: "savings",
      title: STEP_LABELS.savings,
      rows: entered([
        money(ukRules ? "Cash and ISA savings" : "Cash savings", values.cashSavings),
        money("Pension pot", values.pensionPot),
        values.pensionPercent === null
          ? null
          : ["Pension contribution", percent.format(values.pensionPercent / 100)],
        money("Owed on credit cards and loans", values.unsecuredDebt),
      ]),
    },
  ];
  const groups = allGroups.flatMap((group) => {
    const step = steps.indexOf(group.id) + 1;
    return step > 0 ? [{ ...group, step }] : [];
  });

  return (
    <div
      className={classes.root}
      data-testid="onboarding-finish-summary"
      id="onboarding-finish-summary"
    >
      <Heading
        as="h2"
        className={classes.title}
        id="onboarding-review-title"
        size="md"
        tabIndex={-1}
      >
        Review what will be saved
      </Heading>

      {/* The same flat take-home line as every step: an estimate, never a hero (D2), and not a
          card inside the step card. Its label says "(estimate)" unless the figure was typed. */}
      <LiveSummaryBar assumingRegion={assumingRegion} summary={summary} />

      {groups.map((group) => (
        <div className={classes.group} key={group.step}>
          <div className={classes.groupHead}>
            <h3 className={classes.groupTitle}>{group.title}</h3>
            <Button
              aria-label={`Edit ${group.title}`}
              onClick={() => onEdit(group.step)}
              size="sm"
              type="button"
              variant="ghost"
            >
              Edit
            </Button>
          </div>
          {group.rows.length > 0 ? (
            <dl className={classes.rows}>
              {group.rows.map(([label, value]) => (
                <div className={classes.row} key={label}>
                  <dt className={classes.rowLabel}>{label}</dt>
                  <dd className={classes.rowValue}>{value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className={classes.empty}>
              {stepStates[group.id] === "skipped" ? SKIPPED : NOTHING_ADDED}
            </p>
          )}
        </div>
      ))}

      <div className={classes.group}>
        <h3 className={classes.groupTitle}>{SECTIONS_TITLE}</h3>
        <ul aria-label={SECTIONS_TITLE} className={classes.modules}>
          {modules.map((key) => (
            <li key={key}>
              <StatusBadge variant="neutral">{MODULE_LABELS[key] ?? key}</StatusBadge>
            </li>
          ))}
        </ul>
      </div>

      {summary.missingForFinish ? (
        <div
          className={classes.missing}
          data-testid="finish-income-hint"
          id="finish-income-hint"
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a live region on the existing element; <output> is a form-associated element and would change the markup and accessibility tree.
          role="status"
        >
          <span>{summary.missingForFinish} to finish setting up.</span>
          <Button
            onClick={onFixMissing ?? (() => onEdit(1))}
            size="sm"
            type="button"
            variant="outline"
          >
            Edit you and income
          </Button>
        </div>
      ) : null}

      {/* Only when a save went wrong: "Review what will be saved" already says nothing is saved
          yet. Plain body copy, not a notice: the projection notice is this step's one notice (P4). */}
      {saveState !== "idle" ? (
        <p className={classes.saved} data-testid="onboarding-saved-note" id="onboarding-saved-note">
          {SAVED_NOTES[saveState]}
        </p>
      ) : null}

      <ProjectionNotice />

      {error ? (
        <p
          className={classes.error}
          data-testid="onboarding-finish-error"
          id="onboarding-finish-error"
          role="alert"
        >
          <span className={classes.savedIcon}>
            <Icon icon={TriangleAlert} size="sm" stamp="small" />
          </span>
          <span>{error}</span>
        </p>
      ) : null}

      <div className={classes.actions}>
        <Button onClick={onBack} size="sm" type="button" variant="ghost">
          <Icon icon={ArrowLeft} size="sm" /> Back
        </Button>
        <div className={classes.finishGroup}>
          {/* The same save, then the budget page's wizard: onboarding adds no bills or everyday
            costs, so this is where the common ones are offered. Secondary: Finish stays the one
            primary action. */}
          {budgetOpen ? (
            <Button
              disabled={!summary.canFinish || isSubmitting}
              onClick={() => onFinish("budget")}
              type="button"
              variant="outline"
            >
              {FINISH_TO_BUDGET_LABEL}
            </Button>
          ) : null}
          <Button
            aria-describedby={
              [
                error ? "onboarding-finish-error" : null,
                summary.canFinish
                  ? saveState !== "idle"
                    ? "onboarding-saved-note"
                    : null
                  : "finish-income-hint",
              ]
                .filter(Boolean)
                .join(" ") || undefined
            }
            disabled={!summary.canFinish}
            onClick={() => onFinish("dashboard")}
            pending={isSubmitting}
            type="button"
          >
            {isSubmitting ? "Saving…" : FINISH_LABEL}
          </Button>
        </div>
      </div>
    </div>
  );
};
