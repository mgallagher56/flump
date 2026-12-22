import { PHONE_TAB_KEYS } from "@flump/api-contract";
import type { FeatureKey, PhoneTabKey } from "@flump/api-contract";
import { PHONE_TABS } from "@flump/copy/settings";
import { useMemo } from "react";
import { View } from "react-native";
import {
  isPhoneTabEnabled,
  isPhoneTabInCountry,
  pickOf,
  phoneTabLabel,
  placePhoneTab,
} from "../../navigation/phoneTabs";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { FormField } from "../FormField/FormField";
import { SelectField } from "../SelectField/SelectField";
import { createStyles } from "./PhoneTabsSetting.styles";

export interface PhoneTabsSettingProps {
  /** The saved pick, or null when none is saved (the default tabs). */
  phoneTabs: ReadonlyArray<string> | null;
  /** The pages switched on (the profile's `enabledPages`). */
  enabledPages: ReadonlyArray<string> | null | undefined;
  /** The rollout flags: an option whose area is not open yet is left out. Null: all open. */
  features?: ReadonlyArray<FeatureKey> | null;
  /** The profile's country: a page it does not have is left out. Null: the UK. */
  country?: string | null;
  /** The profile's main work is self-employed (one way Work log and invoicing is offered). */
  selfEmployed?: boolean;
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
 * two so no page repeats, switched-off pages stay selectable, a slot holding one carries the
 * switched-off note as its hint, and "Use the default tabs" saves null.
 */
export function PhoneTabsSetting({
  phoneTabs,
  enabledPages,
  features = null,
  country = null,
  selfEmployed = false,
  busy = false,
  disabled = false,
  onChange,
}: PhoneTabsSettingProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // A saved tab the country does not have shows as the page that takes its place on the bar.
  const pick = pickOf(phoneTabs, country);
  const isOn = (key: PhoneTabKey) =>
    isPhoneTabEnabled(enabledPages, key, { selfEmployed, features, country });
  // As web: Work log is offered only to people who work for themselves (or kept if already
  // picked); every other page is offered, marked when switched off.
  const options = PHONE_TAB_KEYS.filter(
    (key) =>
      isPhoneTabInCountry(key, country) && (key !== "invoicing" || isOn(key) || pick.includes(key)),
  ).map((key) => ({
    value: key,
    label: isOn(key) ? phoneTabLabel(key) : `${phoneTabLabel(key)} ${PHONE_TABS.switchedOff}`,
  }));
  const isDefault = phoneTabs === null;

  return (
    <View style={styles.base} testID="settings-phone-tabs-fields">
      {pick.map((key, slot) => {
        const slotLabel = PHONE_TABS.slotLabels[slot];
        if (slotLabel === undefined) {
          return null;
        }
        return (
          <FormField
            key={slotLabel}
            label={slotLabel}
            // Web ties its note to each select (aria-describedby); here it sits under the slot
            // holding the switched-off page.
            hint={isOn(key) ? undefined : PHONE_TABS.switchedOffNote}
            testID={`settings-phone-tab-field-${slot + 2}`}
          >
            <SelectField<PhoneTabKey>
              label={slotLabel}
              options={options}
              value={key}
              editable={!disabled}
              busy={busy}
              testID={`settings-phone-tab-${slot + 2}`}
              onChange={(next) => onChange(placePhoneTab(pick, slot, next))}
            />
          </FormField>
        );
      })}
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
