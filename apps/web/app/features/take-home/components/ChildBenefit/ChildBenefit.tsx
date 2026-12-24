import type { HouseholdChildBenefitChargeResponse } from "@flump/api-contract";
import {
  CHILD_BENEFIT,
  childBenefitAnnouncement,
  childBenefitRows,
  childBenefitSummary,
  childBenefitWorking,
  CHILDREN_OPTIONS,
} from "@flump/copy/childBenefit";
import { SAVE } from "@flump/copy/settings";
import { childBenefitRules, selectChildBenefit } from "@flump/finance-engine";
import type { UkTaxYear } from "@flump/finance-engine";
import { Users } from "@flump/icons/web";
import {
  Button,
  Card,
  CollapsibleDrawer,
  CollapsibleSection,
  controlProps,
  CurrencyInput,
  DataList,
  DELTA_PANEL_COPY,
  FormField,
  InlineAlert,
  LiveRegion,
  ProjectionNotice,
  Select,
  useRememberedOpen,
  VisuallyHidden,
} from "@repo/ui";
import { useEffect, useRef, useState } from "react";
import type { FC } from "react";
import {
  childBenefitBody,
  childBenefitField,
  childBenefitForm,
  childBenefitLink,
  childBenefitSave,
  childBenefitText,
  childBenefitWorkingList,
  numericField,
} from "./ChildBenefit.styles";

export interface ChildBenefitProps {
  /** The saved number of children; 0 when none is saved. */
  savedChildren: number;
  /** The person's own adjusted net income from their saved pay, or null when it is not known. */
  startingIncome: number | null;
  /** Self-employed: that income has no pension payments taken off, and the note says so. */
  startsBeforePension?: boolean;
  /**
   * Whose saved income is higher in the household (E34 C6), null when there is no answer, or
   * "checking" until it is known: the charge waits for it, as it could be the other member's.
   */
  householdHigherIncome: HouseholdChildBenefitChargeResponse["higherIncome"] | "checking";
  /** Called when the section is open, so the household is asked only once someone looks. */
  onOpened?: () => void;
  taxYear: UkTaxYear;
  /**
   * Shows the section's own "Unverified estimate" notice: only where the page has none (the pay
   * figures' notice covers the whole page, one per page).
   */
  showNotice: boolean;
  /** Saves the number, or null to remove it. Rejects when the save fails. */
  onSave: (children: number | null) => Promise<void>;
}

/**
 * Child Benefit on the Income page (UK): what it pays a year for a number of children, and the
 * High Income Child Benefit Charge on the higher income of the household. The number of children is
 * saved, on Save only; the income typed here never is. It never says whether the person can get
 * Child Benefit, and the charge never reaches the pay figures above.
 */
export const ChildBenefit: FC<ChildBenefitProps> = ({
  savedChildren,
  startingIncome,
  startsBeforePension = false,
  householdHigherIncome,
  onOpened,
  taxYear,
  showNotice,
  onSave,
}) => {
  const [open, setOpen] = useRememberedOpen("income.child-benefit", false);
  useEffect(() => {
    if (open) {
      onOpened?.();
    }
  }, [open, onOpened]);
  const [children, setChildren] = useState(savedChildren);
  // The saved number moved (saved here, or on another device): follow it, unless a choice is still
  // waiting to be saved, which stays with its Save button.
  const [lastSaved, setLastSaved] = useState(savedChildren);
  if (savedChildren !== lastSaved) {
    setLastSaved(savedChildren);
    if (children === lastSaved) {
      setChildren(savedChildren);
    }
  }
  // Undefined until the person types: the field then follows the income Flump starts it with.
  const [typedIncome, setTypedIncome] = useState<number | null | undefined>(undefined);
  const [changed, setChanged] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  // Save leaves the page once it has worked, so its result takes the focus.
  const statusRef = useRef<HTMLOutputElement>(null);
  useEffect(() => {
    if (statusNote) {
      statusRef.current?.focus();
    }
  }, [statusNote]);

  // The person's own income would give a charge that is not theirs.
  const others = householdHigherIncome === "other";
  const checking = householdHigherIncome === "checking";
  const startsFrom = others || checking ? null : startingIncome;
  const income = typedIncome === undefined ? startsFrom : typedIncome;
  const rules = childBenefitRules(taxYear);
  const estimate = selectChildBenefit({ children, higherIncome: income, taxYear });
  // Whose charge it is stays said once an income is typed; the other notes are about the start.
  const incomeNote = others
    ? CHILD_BENEFIT.incomeIsOthers
    : typedIncome !== undefined
      ? null
      : checking
        ? CHILD_BENEFIT.incomeChecking
        : startsFrom === null
          ? null
          : startsBeforePension
            ? CHILD_BENEFIT.incomeBeforePension
            : CHILD_BENEFIT.incomeFromPay;
  // The notes above already say what is missing while they show.
  const incomeNeeded = estimate?.charge === null && incomeNote === null;

  const save = async () => {
    setSaving(true);
    setError(null);
    setStatusNote(null);
    try {
      await onSave(children === 0 ? null : children);
      setStatusNote(children === 0 ? CHILD_BENEFIT.removed : CHILD_BENEFIT.saved);
    } catch {
      setError(SAVE.failed);
    } finally {
      setSaving(false);
    }
  };

  return (
    <CollapsibleSection
      description={CHILD_BENEFIT.description}
      headingId="child-benefit-heading"
      icon={Users}
      id="child-benefit"
      open={open}
      summary={savedChildren > 0 ? childBenefitSummary(savedChildren) : undefined}
      title={CHILD_BENEFIT.title}
      tone="neutral"
      onOpenChange={setOpen}
    >
      <Card grain="standard">
        <div
          className={childBenefitBody()}
          data-testid="child-benefit-body"
          id="child-benefit-body"
        >
          <div className={childBenefitForm()}>
            <div className={childBenefitField()}>
              <FormField
                hint={CHILD_BENEFIT.childrenHint}
                id="child-benefit-children"
                label={CHILD_BENEFIT.children}
              >
                {(field) => (
                  <Select
                    {...controlProps(field)}
                    className={numericField()}
                    data-testid="child-benefit-children"
                    disabled={saving}
                    onChange={(event) => {
                      setChildren(Number(event.target.value));
                      setChanged(true);
                      setStatusNote(null);
                      setError(null);
                    }}
                    options={CHILDREN_OPTIONS}
                    value={String(children)}
                  />
                )}
              </FormField>
              {children === savedChildren ? null : (
                <Button
                  className={childBenefitSave()}
                  data-testid="child-benefit-save"
                  id="child-benefit-save"
                  pending={saving}
                  size="sm"
                  variant="secondary"
                  onClick={() => void save()}
                >
                  {children === 0 ? CHILD_BENEFIT.remove : CHILD_BENEFIT.save}
                </Button>
              )}
              {error ? <InlineAlert tone="danger">{error}</InlineAlert> : null}
              {statusNote ? (
                <output
                  className={childBenefitText()}
                  data-testid="child-benefit-status"
                  id="child-benefit-status"
                  ref={statusRef}
                  tabIndex={-1}
                >
                  {statusNote}
                </output>
              ) : null}
            </div>
            {children > 0 ? (
              <div className={childBenefitField()}>
                <FormField
                  hint={CHILD_BENEFIT.incomeHint}
                  id="child-benefit-income"
                  label={CHILD_BENEFIT.income}
                >
                  {(field) => (
                    <CurrencyInput
                      {...controlProps(field)}
                      data-testid="child-benefit-income"
                      min={0}
                      value={income}
                      onValueChange={(value) => {
                        // Leaving the field reports its value again: only a new one is an answer.
                        if (value !== income) {
                          setTypedIncome(value);
                          setChanged(true);
                        }
                      }}
                    />
                  )}
                </FormField>
                {incomeNote ? (
                  <p
                    className={childBenefitText()}
                    data-testid="child-benefit-income-note"
                    id="child-benefit-income-note"
                  >
                    {incomeNote}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
          {estimate ? (
            <>
              <DataList
                items={childBenefitRows(estimate, rules).map((row) => ({
                  id: row.id,
                  label: row.label,
                  secondary: row.note ? <span className={numericField()}>{row.note}</span> : null,
                  valueDisplay: row.figure,
                  total: row.total,
                }))}
                label={CHILD_BENEFIT.resultsLabel}
              />
              <p
                className={childBenefitText()}
                data-testid="child-benefit-not-checked"
                id="child-benefit-not-checked"
              >
                {CHILD_BENEFIT.notChecked}
              </p>
              {incomeNeeded ? (
                <p
                  className={childBenefitText()}
                  data-testid="child-benefit-income-needed"
                  id="child-benefit-income-needed"
                >
                  {CHILD_BENEFIT.incomeNeeded}
                </p>
              ) : null}
              <CollapsibleDrawer title={CHILD_BENEFIT.working} variant="quiet">
                <div className={childBenefitWorkingList()}>
                  {childBenefitWorking(estimate, rules).map((line) => (
                    <p className={childBenefitText()} key={line}>
                      {line}
                    </p>
                  ))}
                  <a
                    className={childBenefitLink()}
                    href={CHILD_BENEFIT.guidanceUrl}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    {CHILD_BENEFIT.guidance}
                    <VisuallyHidden> (opens in a new tab)</VisuallyHidden>
                  </a>
                </div>
              </CollapsibleDrawer>
              {showNotice ? <ProjectionNotice lead={DELTA_PANEL_COPY.unverifiedBanner} /> : null}
            </>
          ) : null}
          <LiveRegion
            announceInitial
            message={changed && estimate ? childBenefitAnnouncement(estimate) : ""}
            visuallyHidden
          />
        </div>
      </Card>
    </CollapsibleSection>
  );
};
