import { WIZARD } from "@flump/copy/budget";
import {
  buildWizardCommonEntryPayload,
  missingWizardCommonItems,
  wizardCommonItems,
  wizardCommonItemsInWords,
} from "@flump/finance-engine/budget";
import type {
  CommonEntryKey,
  HousingPayment,
  WizardCommonEntryTemplate,
} from "@flump/finance-engine/budget";
import { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, View } from "react-native";
import type { IconName } from "../../navigation/navItems";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { ChildCosts } from "../ChildCosts/ChildCosts";
import { Icon } from "../Icon/Icon";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Text } from "../Text/Text";
import { createStyles } from "./BudgetSetupWizard.styles";

/** What the wizard reads of a saved row: enough to match a common item and a linked housing row. */
type WizardEntry = CommonEntryKey & { linkKind?: string | null };

type Step = "welcome" | "defaults";

export interface BudgetSetupWizardProps {
  /** `setup`: the first run, from the welcome. `add`: the common items a saved budget lacks. */
  mode: "setup" | "add";
  /** The saved rows, linked lines included, so nothing already there is added again. */
  entries: ReadonlyArray<WizardEntry>;
  /** How housing is paid, when known: the housing item is then added linked, as web's. */
  housingPayment: HousingPayment | null;
  /**
   * Adds one entry. `key` is the same for an item on every retry during the wizard's life, so a
   * lost answer never adds it twice.
   */
  onAddEntry: (
    entry: WizardCommonEntryTemplate,
    key: string,
  ) => Promise<"saved" | "kept" | "conflict" | "failed">;
  /** The common items are in, or the person went on without them: open the editor for amounts. */
  onComplete: () => void;
  onCancel: () => void;
  /** Makes an idempotency key (expo-crypto in the app). */
  makeKey: () => string;
  /** Whether UK bills (council tax) are offered: `useUkRules()`. The UK when left out. */
  ukRules?: boolean;
  testID?: string;
}

/**
 * Web's `BudgetSetupWizard`, its first steps: the welcome (setup only) and the common entries.
 * Adding puts in only the items the budget does not have (`missingWizardCommonItems`), each with an
 * empty amount, the housing item linked when housing is known (`buildWizardCommonEntryPayload`).
 * The amounts are then filled in the app's budget editor, in place of web's per-section steps
 * (plan 9.10i).
 */
export function BudgetSetupWizard({
  mode,
  entries,
  housingPayment,
  onAddEntry,
  onComplete,
  onCancel,
  makeKey,
  ukRules = true,
  testID = "budget-wizard",
}: BudgetSetupWizardProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const steps = useMemo<ReadonlyArray<Step>>(
    () => (mode === "add" ? ["defaults"] : ["welcome", "defaults"]),
    [mode],
  );
  const [step, setStep] = useState<Step>(steps[0] ?? "defaults");
  const [adding, setAdding] = useState(false);
  const [addingChild, setAddingChild] = useState(false);
  // Leaving while an add is on its way would hide a failed one.
  const locked = adding || addingChild;
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const keys = useRef(new Map<string, string>());
  const index = steps.indexOf(step);
  const missing = missingWizardCommonItems(entries, ukRules);
  const isAdd = mode === "add";

  // The new step is said without moving focus (as the check-in's cards), never on first open.
  const firstStep = useRef(true);
  useEffect(() => {
    if (firstStep.current) {
      firstStep.current = false;
      return;
    }
    const heading = step === "welcome" ? WIZARD.welcomeTitle : WIZARD.defaultsTitle;
    AccessibilityInfo.announceForAccessibility(
      `${WIZARD.stepOf(steps.indexOf(step) + 1, steps.length)}: ${heading}`,
    );
  }, [step, steps]);

  const keyFor = (name: string) => {
    const known = keys.current.get(name);
    if (known) {
      return known;
    }
    const made = makeKey();
    keys.current.set(name, made);
    return made;
  };

  const addCommon = async () => {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setAdding(true);
    setError(null);
    try {
      // One at a time, as web's: the linked housing row is judged against the rows already saved.
      for (const item of missing) {
        const payload = buildWizardCommonEntryPayload(item, housingPayment, entries);
        const result = await onAddEntry(payload, keyFor(item.entry.name));
        // Kept on the phone (Flump could not be reached) counts as added: it shows and is sent later.
        if (result !== "saved" && result !== "kept") {
          setError(WIZARD.addFailed);
          return;
        }
      }
      onComplete();
    } finally {
      inFlight.current = false;
      setAdding(false);
    }
  };

  const title =
    step === "welcome" ? WIZARD.welcomeTitle : isAdd ? WIZARD.addTitle : WIZARD.defaultsTitle;
  const description =
    step === "welcome"
      ? WIZARD.welcomeDescription
      : isAdd
        ? WIZARD.addDescription
        : WIZARD.defaultsDescription;

  return (
    <View style={styles.root} testID={testID}>
      {/* The way out from any step, as web's: the wizard sits in place on the Budget tab, which has
          no header Back. Nothing is typed in the app's steps (amounts are filled in the editor),
          so leaving loses nothing and asks nothing. */}
      <Button
        label={WIZARD.backToBudget}
        variant="link"
        disabled={locked}
        onPress={onCancel}
        testID={`${testID}-exit`}
      />
      <Text color="secondary" tabular testID={`${testID}-progress`}>
        {`${isAdd ? WIZARD.addTitle : WIZARD.setupLabel}. ${WIZARD.stepOf(index + 1, steps.length)}`}
      </Text>
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      <Card>
        <View style={styles.root}>
          <View style={styles.heading}>
            <Text textStyle="heading.md" accessibilityRole="header">
              {title}
            </Text>
            <Text color="secondary">{description}</Text>
          </View>
          {step === "welcome" ? (
            <Points
              styles={styles}
              items={WIZARD.welcomePoints.map((point) => ({ text: point, icon: "circle-check" }))}
            />
          ) : isAdd ? (
            <View style={styles.choice}>
              <Points
                styles={styles}
                label={WIZARD.commonItemsLabel}
                items={wizardCommonItems(ukRules).map((item) => {
                  const has = !missing.includes(item);
                  return {
                    text: has ? `${item.label}${WIZARD.alreadyIn}` : item.label,
                    icon: has ? "circle-check" : "plus",
                  };
                })}
              />
              {missing.length > 0 ? (
                <>
                  <Text color="secondary">{WIZARD.addHint}</Text>
                  <Button
                    label={missing.length === 1 ? WIZARD.addOne : WIZARD.addMany}
                    pending={adding}
                    disabled={locked}
                    onPress={() => void addCommon()}
                    testID={`${testID}-add`}
                  />
                </>
              ) : (
                <Text color="secondary">{WIZARD.allPresent}</Text>
              )}
            </View>
          ) : (
            <>
              <View style={styles.choice}>
                <Text textStyle="heading.sm">{WIZARD.commonTitle}</Text>
                <Text color="secondary">
                  {WIZARD.commonBody(wizardCommonItemsInWords(ukRules))}
                </Text>
                <Button
                  label={WIZARD.addCommon}
                  icon="plus"
                  pending={adding}
                  disabled={locked}
                  onPress={() => void addCommon()}
                  testID={`${testID}-add`}
                />
              </View>
              <View style={styles.choice}>
                <Text textStyle="heading.sm">{WIZARD.blankTitle}</Text>
                <Text color="secondary">{WIZARD.blankBody}</Text>
                <Button
                  label={WIZARD.startBlank}
                  variant="outline"
                  disabled={locked}
                  onPress={onComplete}
                  testID={`${testID}-blank`}
                />
              </View>
            </>
          )}
          {step === "defaults" ? (
            <ChildCosts
              entries={entries}
              onAdd={onAddEntry}
              makeKey={makeKey}
              disabled={adding}
              onSavingChange={setAddingChild}
              testID={`${testID}-child-costs`}
            />
          ) : null}
        </View>
      </Card>
      <View style={styles.nav}>
        <Button
          label={index === 0 ? WIZARD.cancel : WIZARD.back}
          variant="outline"
          disabled={locked}
          onPress={index === 0 ? onCancel : () => setStep(steps[index - 1] ?? "welcome")}
          testID={`${testID}-${index === 0 ? "cancel" : "back"}`}
        />
        {step === "welcome" ? (
          <Button
            label={WIZARD.next}
            onPress={() => setStep("defaults")}
            testID={`${testID}-next`}
          />
        ) : isAdd ? (
          // Web's Next on this step goes on without adding; the app's next place is the editor.
          <Button
            label={WIZARD.next}
            variant="outline"
            disabled={locked}
            onPress={onComplete}
            testID={`${testID}-next`}
          />
        ) : null}
      </View>
    </View>
  );
}

function Points({
  styles,
  items,
  label,
}: {
  styles: ReturnType<typeof createStyles>;
  items: ReadonlyArray<{ text: string; icon: IconName }>;
  label?: string;
}) {
  return (
    <View
      style={styles.points}
      accessibilityLabel={label}
      accessibilityRole={label ? "list" : undefined}
    >
      {items.map((item) => (
        <View key={item.text} style={styles.point}>
          <Icon name={item.icon} size="sm" color="positive" />
          <Text style={styles.pointText}>{item.text}</Text>
        </View>
      ))}
    </View>
  );
}
