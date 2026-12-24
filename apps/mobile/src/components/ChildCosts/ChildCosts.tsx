import { CHILD_COSTS } from "@flump/copy/budget";
import { missingChildCostItems } from "@flump/finance-engine/budget";
import type { CommonEntryKey, WizardCommonEntryTemplate } from "@flump/finance-engine/budget";
import { useMemo, useRef, useState } from "react";
import { AccessibilityInfo, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { useSaidNotSaved } from "../SheetModal/savingOff";
import { Text } from "../Text/Text";
import { createStyles } from "./ChildCosts.styles";

export interface ChildCostsProps {
  /** Every saved row, so a cost already in the budget, in any category, is not offered. */
  entries: ReadonlyArray<CommonEntryKey>;
  /** Adds one entry. `key` is the same on every retry of an item, so a lost answer adds it once. */
  onAdd: (
    entry: WizardCommonEntryTemplate,
    key: string,
  ) => Promise<"saved" | "kept" | "conflict" | "failed">;
  /** Makes an idempotency key (expo-crypto in the app). */
  makeKey: () => string;
  /** Something else on the page is saving. */
  disabled?: boolean;
  /**
   * Told when an add starts and ends, so the page can hold the controls that would close this
   * before a failed add is shown.
   */
  onSavingChange?: (saving: boolean) => void;
  /** Defaults to closed. */
  initiallyOpen?: boolean;
  testID?: string;
}

/**
 * Web's `ChildCosts`: "Costs for children", closed until opened, with each cost the budget does not
 * have added one at a time. Shown to everyone, so Flump never asks who has children.
 */
export function ChildCosts({
  entries,
  onAdd,
  makeKey,
  disabled = false,
  onSavingChange,
  initiallyOpen = false,
  testID = "child-costs",
}: ChildCostsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [adding, setAdding] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const inFlight = useRef(false);
  const keys = useRef(new Map<string, string>());
  const missing = missingChildCostItems(entries);

  const saidNotSaved = useSaidNotSaved();
  const add = async (item: (typeof missing)[number]) => {
    if (inFlight.current || saidNotSaved()) {
      return;
    }
    inFlight.current = true;
    setAdding(item.label);
    onSavingChange?.(true);
    setFailed(false);
    setAdded(null);
    const key = keys.current.get(item.label) ?? makeKey();
    keys.current.set(item.label, key);
    try {
      const result = await onAdd(item.entry, key);
      // Kept on the phone (Flump could not be reached) counts as added: it shows and is sent later.
      if (result === "saved" || result === "kept") {
        // Done with: the same cost deleted and added again is a new add, with a new key.
        keys.current.delete(item.label);
        setAdded(item.label);
        AccessibilityInfo.announceForAccessibility(CHILD_COSTS.added(item.label));
      } else {
        setFailed(true);
      }
    } finally {
      inFlight.current = false;
      setAdding(null);
      onSavingChange?.(false);
    }
  };

  return (
    <CollapsibleDrawer
      label={CHILD_COSTS.title}
      openLabel={CHILD_COSTS.title}
      initiallyOpen={initiallyOpen}
      testID={testID}
    >
      <View style={styles.body}>
        <Text color="secondary">
          {missing.length > 0 ? CHILD_COSTS.hint : CHILD_COSTS.allPresent}
        </Text>
        {added ? <Text testID={`${testID}-added`}>{CHILD_COSTS.added(added)}</Text> : null}
        {failed ? <InlineAlert message={CHILD_COSTS.addFailed} testID={`${testID}-error`} /> : null}
        {missing.map((item) => (
          <Button
            key={item.label}
            label={CHILD_COSTS.add(item.label)}
            icon="plus"
            variant="outline"
            size="sm"
            pending={adding === item.label}
            disabled={disabled || (adding !== null && adding !== item.label)}
            onPress={() => void add(item)}
          />
        ))}
      </View>
    </CollapsibleDrawer>
  );
}
