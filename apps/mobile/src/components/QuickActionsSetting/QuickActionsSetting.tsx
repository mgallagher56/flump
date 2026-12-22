import { placeQuickAction, QUICK_ACTION_KEYS, QUICK_ACTION_MAX } from "@flump/api-contract";
import type { FeatureKey, QuickActionKey } from "@flump/api-contract";
import { QUICK_ACTIONS } from "@flump/copy/settings";
import { useMemo } from "react";
import { View } from "react-native";
import {
  isQuickActionAvailable,
  isQuickActionInCountry,
  quickActionsPickOf,
  quickActionLabel,
} from "../../navigation/quickActions";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { FormField } from "../FormField/FormField";
import { SelectField } from "../SelectField/SelectField";
import { Text } from "../Text/Text";
import { createStyles } from "./QuickActionsSetting.styles";

/** A picker's value for an empty slot. */
const NONE = "none";
type SlotValue = QuickActionKey | typeof NONE;

export interface QuickActionsSettingProps {
  /** The saved pick, or null when none is saved (the default actions). */
  quickActions: ReadonlyArray<string> | null;
  /** The pages switched on (the profile's `enabledPages`). */
  enabledPages: ReadonlyArray<string> | null | undefined;
  /** The rollout flags: an option whose area is not open yet is left out. Null: all open. */
  features?: ReadonlyArray<FeatureKey> | null;
  /** The profile's country: a page it does not have is left out. Null: the UK. */
  country?: string | null;
  /** The profile's main work is self-employed (one way Log work is offered). */
  selfEmployed?: boolean;
  /** A save is running: pickers and the reset button ignore presses until it ends. */
  busy?: boolean;
  /** Offline: controls are disabled and show the saved pick as it was. */
  disabled?: boolean;
  /** Called with the new pick in order (0 to 4 keys), or null for the default actions. */
  onChange: (next: Array<QuickActionKey> | null) => void;
}

/**
 * Up to four pickers choosing the plus menu's "Your quick actions", in order (Marc, 10 Dec 2026
 * build spec), modelled on `PhoneTabsSetting`: a line on what the plus does, picking an action
 * already in another slot swaps the two, "None" empties a slot, an action for a switched-off page
 * stays selectable with a note, and "Use the default actions" saves null.
 */
export function QuickActionsSetting({
  quickActions,
  enabledPages,
  features = null,
  country = null,
  selfEmployed = false,
  busy = false,
  disabled = false,
  onChange,
}: QuickActionsSettingProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const pick = quickActionsPickOf(quickActions, country);
  const isOn = (key: QuickActionKey) =>
    isQuickActionAvailable(enabledPages, key, { selfEmployed, features, country });
  // As the phone tabs: Log work is offered only to people who work for themselves (or kept if
  // already picked); every other action is offered, marked when its page is switched off.
  const options: Array<{ value: SlotValue; label: string }> = [
    { value: NONE, label: QUICK_ACTIONS.none },
    ...QUICK_ACTION_KEYS.filter(
      (key) =>
        isQuickActionInCountry(key, country) &&
        (key !== "logWork" || isOn(key) || pick.includes(key)),
    ).map((key) => ({
      value: key,
      label: isOn(key)
        ? quickActionLabel(key)
        : `${quickActionLabel(key)} ${QUICK_ACTIONS.switchedOff}`,
    })),
  ];
  const isDefault = quickActions === null;

  return (
    <View style={styles.base} testID="settings-quick-actions-fields">
      <Text textStyle="body.sm" color="secondary">
        {QUICK_ACTIONS.choiceLine}
      </Text>
      {Array.from({ length: QUICK_ACTION_MAX }, (_, slot) => {
        const slotLabel = QUICK_ACTIONS.slotLabels[slot] ?? "";
        const key = pick[slot];
        return (
          <FormField
            key={slotLabel}
            label={slotLabel}
            hint={key === undefined || isOn(key) ? undefined : QUICK_ACTIONS.switchedOffNote}
            testID={`settings-quick-action-field-${slot + 1}`}
          >
            <SelectField<SlotValue>
              label={slotLabel}
              options={options}
              value={key ?? NONE}
              editable={!disabled}
              busy={busy}
              testID={`settings-quick-action-${slot + 1}`}
              onChange={(next) =>
                onChange(placeQuickAction(pick, slot, next === NONE ? null : next))
              }
            />
          </FormField>
        );
      })}
      <View style={styles.footer}>
        <Button
          label={QUICK_ACTIONS.defaultButton}
          variant="outline"
          size="sm"
          disabled={isDefault || disabled || busy}
          testID="settings-quick-actions-default"
          onPress={() => onChange(null)}
        />
      </View>
    </View>
  );
}
