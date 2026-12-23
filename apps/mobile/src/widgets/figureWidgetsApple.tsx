import { HStack, Image, Link, ProgressView, Spacer, Text, VStack } from "@expo/ui/swift-ui";
import {
  accessibilityHidden,
  background,
  clipShape,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  layoutPriority,
  lineLimit,
  minimumScaleFactor,
  monospacedDigit,
  multilineTextAlignment,
  padding,
  privacySensitive,
  tint,
  widgetURL,
} from "@expo/ui/swift-ui/modifiers";
import { createWidget } from "expo-widgets";
import type { WidgetEnvironment } from "expo-widgets";
import { FIGURE_WIDGETS, FIGURES_RESTING } from "./figureResting";
import type { FigureWidgetProps } from "./figureResting";

/**
 * The four figure widgets on iPhone and iPad, from one layout, as `figureWidgetsAndroid.tsx`. The
 * small size takes one press for the whole widget, so the timer's button is drawn, not linked. A
 * phone that is locked can still show widgets (Today View), so what is the person's is marked
 * sensitive and iOS covers it until the phone is unlocked. At the largest text sizes the figure
 * takes its room first, then the note under it. Words shrink a little before they are cut: a long
 * client name on the timer still ends in dots, in letters large enough to read.
 */
const FigureApple = (props: FigureWidgetProps, environment: WidgetEnvironment) => {
  "widget";
  const colours = environment.colorScheme === "dark" ? props.dark : props.light;
  const large = environment.widgetFamily === "systemLarge";
  return (
    <VStack
      alignment="leading"
      spacing={4}
      modifiers={[
        frame({ maxWidth: Number.POSITIVE_INFINITY, alignment: "leading" }),
        containerBackground(colours.card, "widget"),
        widgetURL(props.openUrl),
      ]}
    >
      <Text
        modifiers={[
          font({ textStyle: "footnote", weight: "semibold" }),
          foregroundStyle(colours.ink),
          lineLimit(1),
          minimumScaleFactor(0.6),
          privacySensitive(props.personal),
        ]}
      >
        {props.title}
      </Text>
      <Spacer minLength={0} />
      <HStack alignment="lastTextBaseline" spacing={8} modifiers={[layoutPriority(1)]}>
        <Text
          modifiers={[
            font({ textStyle: large ? "largeTitle" : "title2", weight: "bold" }),
            foregroundStyle(colours.figure),
            monospacedDigit(),
            lineLimit(2),
            minimumScaleFactor(0.5),
            privacySensitive(props.personal),
          ]}
        >
          {props.value}
        </Text>
        {props.target === "" ? null : (
          <Text
            modifiers={[
              font({ textStyle: "subheadline" }),
              foregroundStyle(colours.muted),
              monospacedDigit(),
              lineLimit(1),
              minimumScaleFactor(0.6),
              privacySensitive(props.personal),
            ]}
          >
            {props.target}
          </Text>
        )}
      </HStack>
      {props.percent < 0 ? null : (
        <ProgressView
          value={props.percent / 100}
          modifiers={[
            tint(colours.mark),
            accessibilityHidden(true),
            privacySensitive(props.personal),
          ]}
        />
      )}
      {props.rows.map((row) => (
        <HStack key={row.label} spacing={8}>
          <Text
            modifiers={[
              font({ textStyle: "subheadline" }),
              foregroundStyle(colours.muted),
              lineLimit(1),
              minimumScaleFactor(0.6),
              privacySensitive(props.personal),
            ]}
          >
            {row.label}
          </Text>
          <Spacer />
          <Text
            modifiers={[
              font({ textStyle: "subheadline", weight: "semibold" }),
              foregroundStyle(colours.ink),
              monospacedDigit(),
              lineLimit(2),
              minimumScaleFactor(0.8),
              multilineTextAlignment("trailing"),
              privacySensitive(props.personal),
            ]}
          >
            {row.value}
          </Text>
        </HStack>
      ))}
      {props.actions.length === 0 ? null : (
        <HStack spacing={8}>
          {props.actions.map((action) => (
            <Link key={action.key} destination={action.url}>
              <HStack
                spacing={6}
                modifiers={[
                  padding({ horizontal: 8 }),
                  frame({ maxWidth: Number.POSITIVE_INFINITY, minHeight: 48 }),
                  background(colours.tile),
                  clipShape("roundedRectangle", 14),
                ]}
              >
                <Image
                  systemName={action.symbol}
                  size={18}
                  color={colours.mark}
                  modifiers={[accessibilityHidden(true)]}
                />
                <Text
                  modifiers={[
                    font({ textStyle: "subheadline", weight: "semibold" }),
                    foregroundStyle(colours.ink),
                    lineLimit(1),
                    minimumScaleFactor(0.6),
                  ]}
                >
                  {action.label}
                </Text>
              </HStack>
            </Link>
          ))}
        </HStack>
      )}
      <Text
        modifiers={[
          font({ textStyle: "caption" }),
          foregroundStyle(colours.muted),
          lineLimit(2),
          minimumScaleFactor(0.85),
          layoutPriority(0.5),
          privacySensitive(props.personal),
        ]}
      >
        {props.foot}
      </Text>
      {props.button === "" ? null : (
        <Text
          modifiers={[
            font({ textStyle: "subheadline", weight: "semibold" }),
            foregroundStyle(colours.onButton),
            frame({ maxWidth: Number.POSITIVE_INFINITY, minHeight: 36 }),
            background(colours.button),
            clipShape("roundedRectangle", 14),
          ]}
        >
          {props.button}
        </Text>
      )}
    </VStack>
  );
};

/** Made as this file loads, which tells the phone how to draw each widget. */
export const figureWidgets = {
  oneFigure: createWidget<FigureWidgetProps>(
    FIGURE_WIDGETS.oneFigure,
    FigureApple,
    FIGURES_RESTING.oneFigure,
  ),
  workTimer: createWidget<FigureWidgetProps>(
    FIGURE_WIDGETS.workTimer,
    FigureApple,
    FIGURES_RESTING.workTimer,
  ),
  savingsGoal: createWidget<FigureWidgetProps>(
    FIGURE_WIDGETS.savingsGoal,
    FigureApple,
    FIGURES_RESTING.savingsGoal,
  ),
  overview: createWidget<FigureWidgetProps>(
    FIGURE_WIDGETS.overview,
    FigureApple,
    FIGURES_RESTING.overview,
  ),
};
