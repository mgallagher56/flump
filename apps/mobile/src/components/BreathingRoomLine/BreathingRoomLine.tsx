import { BREATHING_ROOM_LINK, breathingRoomLine } from "@flump/copy/savings";
import { breathingRoomPhrase } from "@flump/finance-engine/budget";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Text } from "../Text/Text";
import { createStyles } from "./BreathingRoomLine.styles";

export interface BreathingRoomLineProps {
  /** The engine's `monthsOfCover`, with the person's saved choices. Null shows nothing. */
  months: number | null;
  /** Opens "How long your money lasts" on Budget, where the figure is worked out. */
  onOpen: () => void;
  /** Defaults to "breathing-room-line". */
  testID?: string;
}

export function BreathingRoomLine({
  months,
  onOpen,
  testID = "breathing-room-line",
}: BreathingRoomLineProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  if (months === null) {
    return null;
  }
  return (
    <View style={styles.base} testID={testID}>
      <Text textStyle="body.sm" color="secondary" tabular>
        {breathingRoomLine(breathingRoomPhrase(months))}
      </Text>
      <Button
        label={BREATHING_ROOM_LINK}
        variant="link"
        size="sm"
        accessibilityRole="link"
        testID={`${testID}-link`}
        onPress={onOpen}
      />
    </View>
  );
}
