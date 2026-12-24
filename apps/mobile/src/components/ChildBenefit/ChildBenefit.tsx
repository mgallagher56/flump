/**
 * Web's `ChildBenefit` (Income page, UK): what Child Benefit pays a year for a number of children,
 * and the High Income Child Benefit Charge on the higher income of the household. The number of
 * children is saved, on Save only; the income typed here never is. It never says whether the person
 * can get Child Benefit, and the charge never reaches the pay figures above.
 */
import type { HouseholdChildBenefitChargeResponse } from "@flump/api-contract";
import {
  CHILD_BENEFIT,
  childBenefitAnnouncement,
  childBenefitRows,
  childBenefitSummary,
  childBenefitWorking,
  CHILDREN_OPTIONS,
} from "@flump/copy/childBenefit";
import { ZONE } from "@flump/copy/pay";
import { SAVE } from "@flump/copy/settings";
import { childBenefitRules, selectChildBenefit } from "@flump/finance-engine/pay";
import type { UkTaxYear } from "@flump/finance-engine/pay";
import { useEffect, useMemo, useState } from "react";
import { AccessibilityInfo, Linking, View } from "react-native";
import { OFFLINE_EDITS, SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useRememberedOpen } from "../../theme/SectionOpenProvider/SectionOpenProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { CollapsibleSection } from "../CollapsibleSection/CollapsibleSection";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { DataList } from "../DataList/DataList";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { ProjectionNotice } from "../ProjectionNotice/ProjectionNotice";
import { SelectField } from "../SelectField/SelectField";
import { useSaidNotSaved } from "../SheetModal/savingOff";
import { Text } from "../Text/Text";
import { Toast } from "../Toast/Toast";
import { createStyles } from "./ChildBenefit.styles";

/** The announcement waits for typing to pause, as web's live region. */
const ANNOUNCE_AFTER_MS = 500;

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
  /** Web's `showNotice`: only where the page has no notice of its own (one a page). */
  showNotice: boolean;
  /** "Not sent yet" while a change to the number waits on this phone. */
  notSent?: string | null;
  /** Offline on a phone that keeps no changes: the estimate works, Save waits for the connection. */
  offline?: boolean;
  /** Saves the number, or null to remove it. "kept" is kept on this phone to send later. */
  onSave: (children: number | null) => Promise<"saved" | "kept" | "conflict" | "failed">;
  /** Defaults to "child-benefit". */
  testID?: string;
}

export function ChildBenefit({
  savedChildren,
  startingIncome,
  startsBeforePension = false,
  householdHigherIncome,
  onOpened,
  taxYear,
  showNotice,
  notSent = null,
  offline = false,
  onSave,
  testID = "child-benefit",
}: ChildBenefitProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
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
  const [toast, setToast] = useState<{ message: string; count: number } | null>(null);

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

  const announcement = changed && estimate ? childBenefitAnnouncement(estimate) : "";
  useEffect(() => {
    if (!announcement) {
      return;
    }
    const id = setTimeout(
      () => AccessibilityInfo.announceForAccessibility(announcement),
      ANNOUNCE_AFTER_MS,
    );
    return () => clearTimeout(id);
  }, [announcement]);

  const saidNotSaved = useSaidNotSaved();
  const save = async () => {
    if (saidNotSaved()) {
      return;
    }
    setSaving(true);
    setError(null);
    setToast(null);
    const result = await onSave(children === 0 ? null : children);
    setSaving(false);
    if (result === "conflict" || result === "failed") {
      setError(result === "conflict" ? SAVE.conflict : SAVE.failed);
      return;
    }
    const done = children === 0 ? CHILD_BENEFIT.removed : CHILD_BENEFIT.saved;
    setToast((t) => ({
      message: result === "kept" ? OFFLINE_EDITS.kept : done,
      count: (t?.count ?? 0) + 1,
    }));
  };

  return (
    <CollapsibleSection
      title={CHILD_BENEFIT.title}
      description={CHILD_BENEFIT.description}
      tile={{ name: "users", tone: "neutral" }}
      summary={savedChildren > 0 ? childBenefitSummary(savedChildren) : CHILD_BENEFIT.description}
      open={open}
      onOpenChange={setOpen}
      testID={testID}
    >
      <View style={styles.base}>
        <View style={styles.field}>
          <FormField label={CHILD_BENEFIT.children} hint={CHILD_BENEFIT.childrenHint}>
            <SelectField
              label={CHILD_BENEFIT.children}
              options={CHILDREN_OPTIONS}
              value={String(children)}
              busy={saving}
              onChange={(value) => {
                setChildren(Number(value));
                setChanged(true);
                setError(null);
                setToast(null);
              }}
              testID={`${testID}-children`}
            />
          </FormField>
          {notSent ? (
            <Text textStyle="body.sm" color="secondary" testID={`${testID}-not-sent`}>
              {notSent}
            </Text>
          ) : null}
          {children === savedChildren ? null : (
            <>
              {offline ? (
                <InlineAlert
                  tone="info"
                  message={SAVE_NEEDS_CONNECTION}
                  testID={`${testID}-offline`}
                />
              ) : null}
              <Button
                label={children === 0 ? CHILD_BENEFIT.remove : CHILD_BENEFIT.save}
                variant="secondary"
                size="sm"
                style={styles.action}
                pending={saving}
                disabled={offline}
                onPress={() => void save()}
                testID={`${testID}-save`}
              />
            </>
          )}
          {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
          {toast ? (
            <Toast key={toast.count} message={toast.message} testID={`${testID}-toast`} />
          ) : null}
        </View>
        {children > 0 ? (
          <View style={styles.field}>
            <FormField label={CHILD_BENEFIT.income} hint={CHILD_BENEFIT.incomeHint}>
              <CurrencyInput
                value={income}
                accessibilityLabel={CHILD_BENEFIT.income}
                onValueChange={(value) => {
                  setTypedIncome(value);
                  setChanged(true);
                }}
                testID={`${testID}-income`}
              />
            </FormField>
            {incomeNote ? (
              <Text textStyle="body.sm" color="secondary" testID={`${testID}-income-note`}>
                {incomeNote}
              </Text>
            ) : null}
          </View>
        ) : null}
        {estimate ? (
          <>
            <DataList
              caption={CHILD_BENEFIT.resultsLabel}
              rows={childBenefitRows(estimate, rules)}
              testID={`${testID}-rows`}
            />
            <Text textStyle="body.sm" color="secondary" testID={`${testID}-not-checked`}>
              {CHILD_BENEFIT.notChecked}
            </Text>
            {incomeNeeded ? (
              <Text textStyle="body.sm" color="secondary" testID={`${testID}-income-needed`}>
                {CHILD_BENEFIT.incomeNeeded}
              </Text>
            ) : null}
            <CollapsibleDrawer
              label={CHILD_BENEFIT.working}
              openLabel={CHILD_BENEFIT.working}
              testID={`${testID}-working`}
            >
              {childBenefitWorking(estimate, rules).map((line) => (
                <Text key={line} textStyle="body.sm" color="secondary" tabular>
                  {line}
                </Text>
              ))}
              <Button
                label={CHILD_BENEFIT.guidance}
                variant="link"
                size="sm"
                accessibilityRole="link"
                style={styles.action}
                onPress={() => void Linking.openURL(CHILD_BENEFIT.guidanceUrl)}
                testID={`${testID}-guidance`}
              />
            </CollapsibleDrawer>
            {showNotice ? (
              <ProjectionNotice lead={ZONE.unverifiedBanner} testID={`${testID}-notice`} />
            ) : null}
          </>
        ) : null}
      </View>
    </CollapsibleSection>
  );
}
