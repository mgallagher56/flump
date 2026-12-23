import { Box, Column, Image, Row, Spacer, Text } from "@expo/ui/jetpack-compose";
import {
  background,
  cornerRadius,
  fillMaxSize,
  height,
  openURL,
  paddingAll,
  size,
  width,
} from "@expo/ui/jetpack-compose/modifiers";
import { createWidget } from "expo-widgets";
import type { WidgetEnvironment } from "expo-widgets";
import { QUICK_ADD_RESTING, QUICK_ADD_WIDGET } from "./quickAddResting";
import type { QuickAddProps } from "./quickAddResting";

/**
 * The Quick add widget on Android. The `"widget"` function is turned into text at build time and run
 * outside the app, so it may use only its arguments and the `@expo/ui` parts above: no constants,
 * helpers or hooks from this file. Four columns of 60 dp fit the narrowest four-cell home screen, and
 * fewer actions share the same width. A label grows with the phone's text size until its longest
 * word fills its column, as Android would break the word. A press anywhere else opens the app.
 */
const QuickAddAndroid = (props: QuickAddProps, environment: WidgetEnvironment) => {
  "widget";
  const colours = environment.colorScheme === "dark" ? props.dark : props.light;
  const column = Math.min(100, 240 / Math.max(1, props.actions.length));
  const label = Math.min(props.labelSize, (column * 0.235) / props.textScale);
  return (
    <Box
      contentAlignment="center"
      modifiers={[
        fillMaxSize(),
        background(colours.card),
        cornerRadius(24),
        openURL(props.openUrl),
        paddingAll(4),
      ]}
    >
      {props.actions.length === 0 ? (
        <Column horizontalAlignment="center">
          <Text color={colours.ink} style={{ typography: "titleMedium", fontWeight: "700" }}>
            {props.open}
          </Text>
          <Spacer modifiers={[height(4)]} />
          <Text color={colours.muted} style={{ typography: "bodySmall", textAlign: "center" }}>
            {props.openHint}
          </Text>
        </Column>
      ) : (
        <Row horizontalArrangement="center" verticalAlignment="top">
          {props.actions.map((action) => (
            <Column
              key={action.key}
              horizontalAlignment="center"
              modifiers={[width(column), openURL(action.url)]}
            >
              <Box
                contentAlignment="center"
                modifiers={[size(48, 48), background(colours.tile), cornerRadius(16)]}
              >
                <Image
                  source={{ uri: action.drawable }}
                  tint={colours.mark}
                  contentDescription={null}
                  modifiers={[size(24, 24)]}
                />
              </Box>
              <Spacer modifiers={[height(6)]} />
              <Text
                color={colours.ink}
                maxLines={2}
                style={{ fontSize: label, textAlign: "center" }}
              >
                {action.label}
              </Text>
            </Column>
          ))}
        </Row>
      )}
    </Box>
  );
};

/** Made as this file loads, which tells the phone how to draw the widget. */
export const quickAddWidget = createWidget<QuickAddProps>(
  QUICK_ADD_WIDGET,
  QuickAddAndroid,
  QUICK_ADD_RESTING,
);
