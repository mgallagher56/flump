import { EXAMPLE_PICK, EXAMPLE_WORDS } from "@flump/copy/example";
import type { ExampleId } from "@flump/copy/example";
import { useEffect, useMemo } from "react";
import { BackHandler, Platform, View } from "react-native";
import { AppHeader } from "../../components/AppHeader/AppHeader";
import { pressedStyle } from "../../components/Button/Button.styles";
import { Card } from "../../components/Card/Card";
import { EXAMPLE_VISUAL } from "../../components/ExampleSwitch/exampleVisuals";
import { Icon } from "../../components/Icon/Icon";
import { IconTile } from "../../components/IconTile/IconTile";
import { Pressable } from "../../components/Pressable/Pressable";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./ExamplePicker.styles";

export interface ExamplePickerProps {
  offered: ReadonlyArray<ExampleId>;
  onPick: (id: ExampleId) => void;
  onBack: () => void;
}

/** "Pick an example": who each one is, before the app opens filled in with their figures. */
export function ExamplePicker({ offered, onPick, onBack }: ExamplePickerProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // No stack is under this page, so Android's own Back would close the app.
  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      onBack();
      return true;
    });
    return () => back.remove();
  }, [onBack]);
  return (
    <View style={styles.page}>
      <AppHeader title={EXAMPLE_PICK.title} onBack={onBack} />
      <Screen edges={["right", "bottom", "left"]} testID="example-picker">
        <View style={styles.list}>
          <Text color="secondary">{EXAMPLE_PICK.intro}</Text>
          {offered.map((id) => {
            const { name, description, see } = EXAMPLE_WORDS[id];
            const { icon, tone } = EXAMPLE_VISUAL[id];
            return (
              <Pressable
                key={id}
                accessibilityLabel={`${name}. ${description} ${see}`}
                testID={`example-pick-${id}`}
                style={({ pressed }) => pressedStyle(pressed, Platform.OS)}
                onPress={() => onPick(id)}
              >
                <Card>
                  <View style={styles.top}>
                    <IconTile name={icon} tone={tone} />
                    <Text textStyle="heading.sm" style={styles.name}>
                      {name}
                    </Text>
                    <Icon name="chevron-right" color="primary" />
                  </View>
                  <Text color="secondary">{description}</Text>
                  <Text textStyle="label.md">{see}</Text>
                </Card>
              </Pressable>
            );
          })}
        </View>
      </Screen>
    </View>
  );
}
