import { HStack, Image, Link, Text, VStack, ZStack } from "@expo/ui/swift-ui";
import {
  accessibilityHidden,
  background,
  clipShape,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
  multilineTextAlignment,
  widgetURL,
} from "@expo/ui/swift-ui/modifiers";
import { createWidget } from "expo-widgets";
import type { WidgetEnvironment } from "expo-widgets";
import { QUICK_ADD_RESTING, QUICK_ADD_WIDGET } from "./quickAddResting";
import type { QuickAddProps } from "./quickAddResting";

/**
 * The Quick add widget on iPhone and iPad. As `quickAddAndroid.tsx`, the `"widget"` function may use
 * only its arguments and the `@expo/ui` parts above. The small size takes one press for the whole
 * widget (iOS allows no links inside it), so it holds the first action alone.
 */
const QuickAddApple = (props: QuickAddProps, environment: WidgetEnvironment) => {
  "widget";
  const colours = environment.colorScheme === "dark" ? props.dark : props.light;
  const small = environment.widgetFamily === "systemSmall";
  const first = props.actions[0];
  if (first === undefined) {
    return (
      <VStack
        spacing={4}
        modifiers={[containerBackground(colours.card, "widget"), widgetURL(props.openUrl)]}
      >
        <Text
          modifiers={[
            font({ textStyle: "headline", weight: "bold" }),
            foregroundStyle(colours.ink),
            multilineTextAlignment("center"),
          ]}
        >
          {props.open}
        </Text>
        <Text
          modifiers={[
            font({ textStyle: "caption" }),
            foregroundStyle(colours.muted),
            multilineTextAlignment("center"),
            minimumScaleFactor(0.8),
          ]}
        >
          {props.openHint}
        </Text>
      </VStack>
    );
  }
  const button = (action: QuickAddProps["actions"][number]) => (
    <VStack spacing={6} modifiers={[frame({ maxWidth: Number.POSITIVE_INFINITY })]}>
      <ZStack
        modifiers={[
          frame({ width: 52, height: 52 }),
          background(colours.tile),
          clipShape("roundedRectangle", 18),
          accessibilityHidden(true),
        ]}
      >
        <Image systemName={action.symbol} size={22} color={colours.mark} />
      </ZStack>
      <Text
        modifiers={[
          font({ textStyle: small ? "headline" : "caption", weight: "semibold" }),
          foregroundStyle(colours.ink),
          multilineTextAlignment("center"),
          lineLimit(2),
          minimumScaleFactor(0.8),
        ]}
      >
        {action.label}
      </Text>
    </VStack>
  );
  if (small) {
    return (
      <VStack modifiers={[containerBackground(colours.card, "widget"), widgetURL(first.url)]}>
        {button(first)}
      </VStack>
    );
  }
  return (
    <HStack
      alignment="top"
      spacing={8}
      modifiers={[containerBackground(colours.card, "widget"), widgetURL(props.openUrl)]}
    >
      {props.actions.map((action) => (
        <Link key={action.key} destination={action.url}>
          {button(action)}
        </Link>
      ))}
    </HStack>
  );
};

/** Made as this file loads, which tells the phone how to draw the widget. */
export const quickAddWidget = createWidget<QuickAddProps>(
  QUICK_ADD_WIDGET,
  QuickAddApple,
  QUICK_ADD_RESTING,
);
