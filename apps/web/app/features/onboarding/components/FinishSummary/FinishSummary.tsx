import type { SettingsSwitchKey } from "@flump/api-contract";
import {
  EMPLOYMENT_OPTIONS,
  HOUSING_OPTIONS,
  REGION_OPTIONS,
  REVIEW,
  REVIEW_HOUSING_COST,
  REVIEW_ROWS,
  SETUP_REASONS,
  SETUP_REVIEW,
  STUDENT_LOAN_OPTIONS,
} from "@flump/copy/onboarding";
import { setupReason } from "@flump/finance-engine/onboarding";
import { TriangleAlert } from "@flump/icons/web";
import { Button, Heading, Icon, ProjectionNotice } from "@repo/ui";
import { ArrowLeft } from "lucide-react";
import type { FC } from "react";
import { SectionSwitchList } from "~/features/intro/components/SectionSwitchList/SectionSwitchList";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { birthYearFromAge } from "../../age";
import type { OnboardingSummary } from "../../deriveOnboardingSummary";
import { ownsHome, STEP_IDS, STEP_LABELS } from "../../types";
import type { OnboardingValues, StepId } from "../../types";
import type { FinishSaveState } from "../../useFinishOnboarding";
import type { StepOutcome } from "../../useOnboardingForm";
import { LiveSummaryBar } from "../LiveSummaryBar/LiveSummaryBar";
import { finishSummaryRecipe } from "./FinishSummary.styles";

export interface FinishSummaryProps {
  values: OnboardingValues;
  summary: OnboardingSummary;
  /** The areas a pick or an answer switched on, each with its switch; those off again included. */
  switches: ReadonlyArray<SettingsSwitchKey>;
  /** The names of the pages everyone has (`openAlwaysNames`). */
  alwaysOn: ReadonlyArray<string>;
  /** The areas picked at the start of set-up, so each switch can say why it is on. */
  picked?: ReadonlyArray<SettingsSwitchKey>;
  isSwitchOn: (key: SettingsSwitchKey) => boolean;
  onSwitch: (key: SettingsSwitchKey, on: boolean) => void;
  isSubmitting: boolean;
  /** Saves everything, then opens Home. */
  onFinish: () => void;
  onBack: () => void;
  /** Jump to a step (counting from 1) to add or change something. */
  onEdit: (step: number) => void;
  /**
   * "Go to Income" when something Finish needs is missing. Defaults to `onEdit(1)`; the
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
  /** False outside the UK: no student loan row, and the savings row names no ISA. */
  ukRules?: boolean;
}

const labelsByValue = (options: ReadonlyArray<{ value: string; label: string }>) =>
  Object.fromEntries(options.map((o) => [o.value, o.label]));
const REGIONS: Record<string, string> = labelsByValue(REGION_OPTIONS);
const HOUSING: Record<string, string> = labelsByValue(HOUSING_OPTIONS);
const EMPLOYMENT: Record<string, string> = labelsByValue(EMPLOYMENT_OPTIONS);
const STUDENT_LOANS: Record<string, string> = labelsByValue(STUDENT_LOAN_OPTIONS);
const percent = new Intl.NumberFormat("en-GB", { style: "percent", maximumFractionDigits: 1 });

const NOTHING_ADDED = REVIEW.nothingAdded;
const SKIPPED = REVIEW.skipped;

export const SAVED_NOTES: Record<FinishSaveState, string> = {
  idle: "Held in this browser tab until you finish. Nothing is saved to your account yet.",
  partial: REVIEW.savedNotes.partial,
  unconfirmed: REVIEW.savedNotes.webUnconfirmed,
};

type Row = [label: string, value: string];

/** Only the rows the person actually entered: no "Not set" or "Not applicable" rows. */
const entered = (rows: Array<Row | null>): Array<Row> =>
  rows.filter((row): row is Row => row !== null);

export const FinishSummary: FC<FinishSummaryProps> = ({
  values,
  summary,
  switches,
  alwaysOn,
  picked = [],
  isSwitchOn,
  onSwitch,
  isSubmitting,
  onFinish,
  onBack,
  onEdit,
  onFixMissing,
  error = null,
  saveState = "idle",
  stepStates = {},
  steps = STEP_IDS,
  ukRules = true,
}) => {
  const classes = finishSummaryRecipe();
  const { formatCurrency } = useFormatCurrency();
  // Only a gross salary is taxed by region; a typed take-home needs no assumption.
  const assumingRegion = values.taxRegion === null && values.incomeMode === "gross";
  const money = (label: string, v: number | null): Row | null =>
    v === null ? null : [label, formatCurrency(v)];
  const monthly = (label: string, v: number | null): Row | null =>
    v === null ? null : [label, REVIEW.aMonth(formatCurrency(v))];
  const status = values.housingStatus;
  const housingCostLabel = status ? REVIEW_HOUSING_COST[status] : undefined;

  const allGroups: Array<{ id: StepId; title: string; rows: Array<Row> }> = [
    {
      id: "income",
      title: STEP_LABELS.income,
      rows: entered([
        values.incomeMode === "gross"
          ? money(REVIEW_ROWS.gross, values.grossSalary)
          : monthly(REVIEW_ROWS.takeHome, values.monthlyTakeHome),
        [REVIEW_ROWS.employment, EMPLOYMENT[values.employmentType]],
        values.taxRegion
          ? [REVIEW_ROWS.region, REGIONS[values.taxRegion] ?? values.taxRegion]
          : null,
        // An age that cannot be saved is left out, matching what Finish stores.
        birthYearFromAge(values.age) === undefined ? null : [REVIEW_ROWS.age, String(values.age)],
        ukRules
          ? [
              REVIEW_ROWS.studentLoan,
              STUDENT_LOANS[values.studentLoanPlan] ?? values.studentLoanPlan,
            ]
          : null,
      ]),
    },
    {
      id: "housing",
      title: STEP_LABELS.housing,
      rows: entered([
        status ? [REVIEW_ROWS.housing, HOUSING[status]] : null,
        housingCostLabel ? monthly(housingCostLabel, values.monthlyHousingCost) : null,
        ownsHome(status) ? money(REVIEW_ROWS.homeValue, values.propertyValue) : null,
        status === "mortgage" ? money(REVIEW_ROWS.mortgage, values.mortgageBalance) : null,
        monthly(REVIEW_ROWS.other, values.monthlyOtherOutgoings),
      ]),
    },
    {
      id: "savings",
      title: STEP_LABELS.savings,
      rows: entered([
        money(ukRules ? REVIEW_ROWS.cash : REVIEW_ROWS.cashOutsideUk, values.cashSavings),
        money(REVIEW_ROWS.pot, values.pensionPot),
        values.pensionPercent === null
          ? null
          : [REVIEW_ROWS.percent, percent.format(values.pensionPercent / 100)],
        money(REVIEW_ROWS.debt, values.unsecuredDebt),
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
        {STEP_LABELS.review}
      </Heading>
      <p className={classes.lead}>{SETUP_REVIEW.line}</p>

      {/* The same flat take-home line as every step: an estimate, never a hero (D2), and not a
          card inside the step card. Its label says "(estimate)" unless the figure was typed. */}
      <LiveSummaryBar assumingRegion={assumingRegion} summary={summary} />

      {groups.map((group) => (
        <div className={classes.group} key={group.step}>
          <div className={classes.groupHead}>
            <h3 className={classes.groupTitle}>{group.title}</h3>
            <Button
              aria-label={REVIEW.editGroup(group.title)}
              onClick={() => onEdit(group.step)}
              size="sm"
              type="button"
              variant="ghost"
            >
              {REVIEW.edit}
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
        <h3 className={classes.groupTitle}>{SETUP_REVIEW.switchesTitle}</h3>
        {switches.length > 0 ? (
          <SectionSwitchList
            disabled={isSubmitting}
            hintFor={(key) => SETUP_REASONS[setupReason(key, values, picked)]}
            idPrefix="review-switch"
            isOn={isSwitchOn}
            onChange={onSwitch}
            switches={switches}
          />
        ) : null}
        <p className={classes.empty}>
          {SETUP_REVIEW.always(alwaysOn)} {SETUP_REVIEW.more}
        </p>
      </div>

      {summary.missingForFinish ? (
        <div
          className={classes.missing}
          data-testid="finish-income-hint"
          id="finish-income-hint"
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a live region on the existing element; <output> is a form-associated element and would change the markup and accessibility tree.
          role="status"
        >
          <span>{REVIEW.missingLine(summary.missingForFinish)}</span>
          <Button
            onClick={onFixMissing ?? (() => onEdit(1))}
            size="sm"
            type="button"
            variant="outline"
          >
            {REVIEW.editIncome}
          </Button>
        </div>
      ) : null}

      {/* Only when a save went wrong: the button below says that finishing is still to come. Plain
          body copy, not a notice: the projection notice is this step's one notice (P4). */}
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
          className={classes.finish}
          disabled={!summary.canFinish}
          onClick={onFinish}
          pending={isSubmitting}
          type="button"
        >
          {isSubmitting ? REVIEW.saving : REVIEW.finish}
        </Button>
      </div>
    </div>
  );
};
