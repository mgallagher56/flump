import { SECTION_SWITCH_COPY } from "@flump/api-contract";
import type { SectionSwitchKey } from "@flump/api-contract";
import { useMemo } from "react";
import { View } from "react-native";
import { SECTION_SWITCH_TILE } from "../../illustrations/introVisuals";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { IconTile } from "../IconTile/IconTile";
import { Switch } from "../Switch/Switch";
import { createStyles } from "./SectionSwitchList.styles";

export interface SectionSwitchListProps {
  /** The switches to show, in order: those whose area is open (`openSectionSwitches`). */
  switches: ReadonlyArray<SectionSwitchKey>;
  /** Whether each switch is on. */
  isOn: (key: SectionSwitchKey) => boolean;
  onChange: (key: SectionSwitchKey, on: boolean) => void;
  /** Every switch waits (the tour's save). */
  disabled?: boolean;
  /** The switch whose save is on its way: announced as busy, presses ignored. */
  busyKey?: SectionSwitchKey | null;
  /** Each switch's testID is `<testID>-<key>`, so the tour and Settings never clash. */
  testID: string;
}

/**
 * The sections not everyone needs (web's `SectionSwitchList`), each with its stamp, name and one
 * line from the shared copy (SECTION_SWITCH_COPY): the tour's last screen and Settings' Sections you
 * use show the same list. The stamp is decorative; the switch is named by its label.
 */
export function SectionSwitchList({
  switches,
  isOn,
  onChange,
  disabled = false,
  busyKey = null,
  testID,
}: SectionSwitchListProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.list} testID={testID}>
      {switches.map((key) => {
        const copy = SECTION_SWITCH_COPY[key];
        const tile = SECTION_SWITCH_TILE[key];
        return (
          <View key={key} style={styles.row}>
            <IconTile name={tile.name} tone={tile.tone} />
            <View style={styles.switch}>
              <Switch
                label={copy.label}
                hint={copy.description}
                value={isOn(key)}
                busy={busyKey === key}
                disabled={disabled}
                testID={`${testID}-${key}`}
                onValueChange={(next) => onChange(key, next)}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}
