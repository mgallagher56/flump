import { DEFAULT_PHONE_TABS, PHONE_TAB_KEYS } from "@flump/api-contract";
import type { PhoneTabKey } from "@flump/api-contract";
import { useMemo } from "react";
import { View } from "react-native";
import { PHONE_TABS } from "../../copy/settings";
import {
  isPhoneTabEnabled,
  phoneTabLabel,
  pickOf,
  placePhoneTab,
} from "../../navigation/phoneTabs";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { FormField } from "../FormField/FormField";
import { SelectField } from "../SelectField/SelectField";
import { Text } from "../Text/Text";
import { createStyles } from "./PhoneTabsSetting.styles";

export interface PhoneTabsSettingProps {
  /** The saved pick, or null when none is saved (the default tabs). */
  phoneTabs: ReadonlyArray<string> | null;
  /** The pages switched on (the profile's `enabledPages`). */
  enabledPages: ReadonlyArray<string> | null | undefined;
  /** A save is running: pickers and the reset button ignore presses until it ends. */
  busy?: boolean;
  /** Offline: controls are disabled and show the saved pick as it was. */
  disabled?: boolean;
  /** Called with the new three middle tabs, or null for the default tabs. */
  onChange: (next: Array<PhoneTabKey> | null) => void;
}

/**
 * Three pickers choosing which pages sit between Home and More on the phone bar (owner decision,
 * 9 Dec 2026). Matches web's `PhoneTabsSetting`: picking a page already in another slot swaps the
 * two so no page repeats, switched-off pages stay selectable with a note, and "Use the default
 * tabs" saves null.
 */
export function PhoneTabsSetting({
  phoneTabs,
  enabledPages,
  busy = false,
  disabled = false,
  onChange,
}: PhoneTabsSettingProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const pick = pickOf(phoneTabs);
  const options = PHONE_TAB_KEYS.map((key) => ({
    value: key,
    label: isPhoneTabEnabled(enabledPages, key)
      ? phoneTabLabel(key)
      : `${phoneTabLabel(key)} ${PHONE_TABS.switchedOff}`,
  }));
  const anySwitchedOff = pick.some((key) => !isPhoneTabEnabled(enabledPages, key));
  const isDefault = phoneTabs === null;

  return (
    <View style={styles.base} testID="settings-phone-tabs-fields">
      {PHONE_TABS.slotLabels.map((slotLabel, slot) => (
        <FormField
          key={slotLabel}
          label={slotLabel}
          testID={`settings-phone-tab-field-${slot + 2}`}
        >
          <SelectField<PhoneTabKey>
            label={slotLabel}
            options={options}
            value={pick[slot] ?? DEFAULT_PHONE_TABS[slot] ?? "accounts"}
            editable={!disabled}
            busy={busy}
            testID={`settings-phone-tab-${slot + 2}`}
            onChange={(key) => onChange(placePhoneTab(pick, slot, key))}
          />
        </FormField>
      ))}
      {anySwitchedOff ? (
        <Text textStyle="body.sm" color="secondary" testID="settings-phone-tabs-switched-off">
          {PHONE_TABS.switchedOffNote}
        </Text>
      ) : null}
      <View style={styles.footer}>
        <Button
          label={PHONE_TABS.defaultButton}
          variant="outline"
          size="sm"
          disabled={isDefault || disabled || busy}
          testID="settings-phone-tabs-default"
          onPress={() => onChange(null)}
        />
      </View>
    </View>
  );
}
