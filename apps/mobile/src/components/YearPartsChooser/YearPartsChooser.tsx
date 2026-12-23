import { withYourYearPart, YOUR_YEAR_PARTS } from "@flump/api-contract";
import type { YourYearPart } from "@flump/api-contract";
import { YOUR_YEAR, YOUR_YEAR_PART_COPY } from "@flump/copy/yourYear";
import { useMemo } from "react";
import { View } from "react-native";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Text } from "../Text/Text";
import { TickBox } from "../TickBox/TickBox";
import { createStyles } from "./YearPartsChooser.styles";

export interface YearPartsChooserProps {
  /** The hidden parts, saved or being saved; null for none. */
  hidden: ReadonlyArray<string> | null;
  /** Called with the new hidden list; each tick saves at once. */
  onChange: (hidden: Array<YourYearPart>) => void;
  /** A save is running: the boxes wait for it, so two never race. */
  busy?: boolean;
  offline?: boolean;
  error?: string | null;
  testID?: string;
}

/** "Choose what shows here" on "Your year": web's sheet of ticks, opened in place on the phone. */
export function YearPartsChooser({
  hidden,
  onChange,
  busy = false,
  offline = false,
  error = null,
  testID = "year-parts",
}: YearPartsChooserProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <>
      {/* Outside the drawer: a save can fail after it is closed. */}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      <CollapsibleDrawer label={YOUR_YEAR.choose} openLabel={YOUR_YEAR.done} testID={testID}>
        <View style={styles.base}>
          <Text textStyle="body.sm" color="secondary">
            {YOUR_YEAR.chooseRule}
          </Text>
          {offline ? (
            <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
          ) : null}
          {YOUR_YEAR_PARTS.map((part) => (
            <TickBox
              key={part}
              label={YOUR_YEAR_PART_COPY[part].label}
              hint={YOUR_YEAR_PART_COPY[part].description}
              checked={!hidden?.includes(part)}
              disabled={offline || busy}
              testID={`${testID}-${part}`}
              onChange={(shown) => onChange(withYourYearPart(hidden, part, shown))}
            />
          ))}
        </View>
      </CollapsibleDrawer>
    </>
  );
}
