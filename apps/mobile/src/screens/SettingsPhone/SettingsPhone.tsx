import { Card } from "../../components/Card/Card";
import { HideAmountsSetting } from "../../components/HideAmountsSetting/HideAmountsSetting";
import { OptionList } from "../../components/OptionList/OptionList";
import { Screen } from "../../components/Screen/Screen";
import { PHONE } from "../../copy/settings";
import type { ThemePreference } from "../../device/themePreference";
import { useHideAmountsChoice } from "../../theme/hideAmounts";
import { useThemeChoice } from "../../theme/ThemeProvider/ThemeProvider";
import { AppLockRow } from "../AppLockRow/AppLockRow";

const THEME_OPTIONS: ReadonlyArray<{ value: ThemePreference; label: string }> = [
  { value: "system", label: PHONE.system },
  { value: "light", label: PHONE.light },
  { value: "dark", label: PHONE.dark },
];

/**
 * Settings, This phone (E12 S9, plan 9.10; CROSS-PLATFORM X9): choices kept on this phone only. The
 * colour theme writes the same stored choice as the header's button. Hide amounts (E12 S18) sits
 * between the theme and app lock and changes at once. Works offline: nothing here talks to Flump.
 */
export function SettingsPhone() {
  const { preference, setPreference } = useThemeChoice();
  const hideAmounts = useHideAmountsChoice();
  return (
    <Screen edges={["right", "bottom", "left"]} testID="settings-phone">
      <Card>
        <OptionList
          label={PHONE.themeTitle}
          hint={PHONE.themeHint}
          options={THEME_OPTIONS}
          value={preference}
          testID="settings-theme"
          onChange={setPreference}
        />
      </Card>
      {hideAmounts ? (
        <Card>
          <HideAmountsSetting value={hideAmounts.on} onChange={hideAmounts.setOn} />
        </Card>
      ) : null}
      <AppLockRow />
    </Screen>
  );
}
