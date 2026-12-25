import { useMemo } from "react";
import { View } from "react-native";
import type { IntroTile } from "../../illustrations/introVisuals";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Icon } from "../Icon/Icon";
import { IconTile } from "../IconTile/IconTile";
import { Text } from "../Text/Text";
import { TintPanel } from "../TintPanel/TintPanel";
import type { PanelTint } from "../TintPanel/TintPanel.styles";
import { createStyles } from "./HintRow.styles";

export interface HintRowProps {
  title: string;
  line: string;
  tint: PanelTint;
  tile?: IntroTile;
  onPress?: () => void;
  disabled?: boolean;
  testID?: string;
}

export function HintRow({ title, line, tint, tile, onPress, disabled, testID }: HintRowProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <TintPanel
      tint={tint}
      style={styles.row}
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={`${title} ${line}`}
      testID={testID}
    >
      {tile ? <IconTile name={tile.name} tone={tile.tone} growWithText={false} /> : null}
      <View style={styles.words}>
        <Text textStyle="label.md">{title}</Text>
        <Text textStyle="body.sm" color="secondary">
          {line}
        </Text>
      </View>
      {onPress ? <Icon name="chevron-right" color="primary" /> : null}
    </TintPanel>
  );
}
