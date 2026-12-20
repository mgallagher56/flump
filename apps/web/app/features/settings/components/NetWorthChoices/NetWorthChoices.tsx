import { Scale } from "@flump/icons/web";
import { Card, PageSection, Switch } from "@repo/ui";
import { useEffect, useState } from "react";
import type { FC } from "react";
import { sectionCard, statusText } from "~/features/settings/settings.styles";
import { bareHelper, bareStack, choiceList, choicesAnchor } from "./NetWorthChoices.styles";

/** The anchor the "Change what counts" links point at (/app/settings?tab=general#net-worth). */
const NET_WORTH_CHOICES_ID = "net-worth";

export const NET_WORTH_CHOICES_TITLE = "What counts in your net worth";
export const PROPERTY_CHOICE_LABEL = "Count property you own, less the mortgage on it";
export const STUDENT_LOAN_CHOICE_LABEL = "Count your student loan as a debt";
export const PENSION_CHOICE_LABEL = "Count your pensions in what you own";
export const NET_WORTH_CHOICES_HELPER =
  "Other debts, including loans secured on your home, always count. Changes are saved straight away.";

const HELPER_ID = "net-worth-choices-helper";
export const NET_WORTH_CHOICES_ERROR =
  "We could not save that change. Nothing has changed. Try again.";

interface NetWorthChoicesUpdate {
  netWorthCountsProperty?: boolean;
  netWorthCountsStudentLoan?: boolean;
  netWorthCountsPension?: boolean;
}

export interface NetWorthChoicesProps {
  /** The saved choices (the profile's basis). */
  countProperty: boolean;
  countStudentLoan: boolean;
  countPension: boolean;
  /**
   * Which choices to offer (owner ruling 2026-11-15): the property switch once the user has a
   * property or mortgage account, the student loan switch once they have a student loan account,
   * the pension switch once they have a pension account. All default to true. With none, the
   * whole group is hidden. Hiding a switch never changes or resets the saved choice.
   */
  showProperty?: boolean;
  showStudentLoan?: boolean;
  showPension?: boolean;
  /** Saves one change through the profile update. Rejects when the save fails. */
  onSave: (update: NetWorthChoicesUpdate) => Promise<void>;
  /**
   * `"section"` (default): Settings' titled section on a card. `"bare"`: the helper line, the
   * switches and any error alone, for a dialog whose title already names them (Home's net worth
   * edit button, owner 20 December 2026). One control, two frames.
   */
  frame?: "section" | "bare";
}

/** Each choice's profile field. */
const FIELD = {
  countProperty: "netWorthCountsProperty",
  countStudentLoan: "netWorthCountsStudentLoan",
  countPension: "netWorthCountsPension",
} as const;

/**
 * The net worth choices (owner rulings): property with its mortgage, the student loan, and
 * pensions (owner, 19 December 2026: off by default).
 * Each switch saves as soon as it changes, like "Sections you use", and goes back if the save
 * fails. The words state what each choice does and never suggest which is better.
 */
export const NetWorthChoices: FC<NetWorthChoicesProps> = ({
  countProperty,
  countStudentLoan,
  countPension,
  showProperty = true,
  showStudentLoan = true,
  showPension = true,
  onSave,
  frame = "section",
}) => {
  const [values, setValues] = useState({ countProperty, countStudentLoan, countPension });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setValues({ countProperty, countStudentLoan, countPension });
  }, [countProperty, countStudentLoan, countPension]);

  // A "Change what counts" link lands here; the tab renders after the page, so scroll once.
  useEffect(() => {
    if (typeof window === "undefined" || window.location.hash !== `#${NET_WORTH_CHOICES_ID}`) {
      return;
    }
    document.getElementById(NET_WORTH_CHOICES_ID)?.scrollIntoView?.({ block: "start" });
  }, []);

  const change = async (key: keyof typeof values, on: boolean) => {
    // While a save is in flight the switches stay focusable (aria-disabled, not disabled, so
    // keyboard focus is kept) and further changes are ignored; the controlled value holds.
    if (saving) {
      return;
    }
    const previous = values;
    setValues({ ...values, [key]: on });
    setSaving(true);
    setError(null);
    try {
      await onSave({ [FIELD[key]]: on });
    } catch {
      setValues(previous);
      setError(NET_WORTH_CHOICES_ERROR);
    } finally {
      setSaving(false);
    }
  };

  if (!showProperty && !showStudentLoan && !showPension) {
    return null;
  }

  const switches = (
    <div className={choiceList()}>
      {showProperty ? (
        <Switch
          aria-describedby={HELPER_ID}
          aria-disabled={saving || undefined}
          checked={values.countProperty}
          data-testid="net-worth-counts-property"
          id="net-worth-counts-property"
          label={PROPERTY_CHOICE_LABEL}
          onChange={(e) => void change("countProperty", e.target.checked)}
        />
      ) : null}
      {showStudentLoan ? (
        <Switch
          aria-describedby={HELPER_ID}
          aria-disabled={saving || undefined}
          checked={values.countStudentLoan}
          data-testid="net-worth-counts-student-loan"
          id="net-worth-counts-student-loan"
          label={STUDENT_LOAN_CHOICE_LABEL}
          onChange={(e) => void change("countStudentLoan", e.target.checked)}
        />
      ) : null}
      {showPension ? (
        <Switch
          aria-describedby={HELPER_ID}
          aria-disabled={saving || undefined}
          checked={values.countPension}
          data-testid="net-worth-counts-pension"
          id="net-worth-counts-pension"
          label={PENSION_CHOICE_LABEL}
          onChange={(e) => void change("countPension", e.target.checked)}
        />
      ) : null}
    </div>
  );
  const errorLine = error ? (
    <p
      className={statusText({ tone: "danger" })}
      data-testid="net-worth-choices-error"
      id="net-worth-choices-error"
      role="alert"
    >
      {error}
    </p>
  ) : null;

  if (frame === "bare") {
    return (
      <div className={bareStack()} data-testid="net-worth-choices" id="net-worth-choices">
        <p className={bareHelper()} id={HELPER_ID}>
          {NET_WORTH_CHOICES_HELPER}
        </p>
        {switches}
        {errorLine}
      </div>
    );
  }

  return (
    <PageSection
      className={choicesAnchor()}
      // The switches below point at this line, so it keeps its id.
      description={<span id={HELPER_ID}>{NET_WORTH_CHOICES_HELPER}</span>}
      headingId="net-worth-choices-heading"
      icon={Scale}
      id={NET_WORTH_CHOICES_ID}
      title={NET_WORTH_CHOICES_TITLE}
      tone="neutral"
    >
      <Card grain="standard" className={sectionCard()}>
        {switches}
        {errorLine}
      </Card>
    </PageSection>
  );
};
