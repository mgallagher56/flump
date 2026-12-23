import {
  Box,
  Column,
  Image,
  LinearProgressIndicator,
  Row,
  Spacer,
  Text,
} from "@expo/ui/jetpack-compose";
import {
  background,
  cornerRadius,
  fillMaxSize,
  fillMaxWidth,
  height,
  openURL,
  padding,
  paddingAll,
  size,
  width,
} from "@expo/ui/jetpack-compose/modifiers";
import { createWidget } from "expo-widgets";
import type { WidgetEnvironment } from "expo-widgets";
import { FIGURE_WIDGETS, FIGURES_RESTING } from "./figureResting";
import type { FigureWidgetProps } from "./figureResting";

/**
 * The four figure widgets on Android, from one layout: each draws the parts it was given. As
 * `quickAddAndroid.tsx`, the `"widget"` function runs outside the app and may use only its arguments
 * and the `@expo/ui` parts above.
 */
const FigureAndroid = (props: FigureWidgetProps, environment: WidgetEnvironment) => {
  "widget";
  const colours = environment.colorScheme === "dark" ? props.dark : props.light;
  const large = props.rows.length > 0;
  return (
    <Box
      contentAlignment="centerStart"
      modifiers={[
        fillMaxSize(),
        background(colours.card),
        cornerRadius(24),
        openURL(props.openUrl),
        paddingAll(12),
      ]}
    >
      <Column modifiers={[fillMaxWidth()]}>
        <Text
          color={colours.ink}
          maxLines={1}
          style={{ typography: "labelMedium", fontWeight: "600" }}
        >
          {props.title}
        </Text>
        <Spacer modifiers={[height(4)]} />
        <Row verticalAlignment="bottom">
          <Text
            color={colours.figure}
            maxLines={2}
            style={{
              typography:
                props.button !== "" ? "titleMedium" : large ? "headlineLarge" : "titleLarge",
              fontWeight: "700",
            }}
          >
            {props.value}
          </Text>
          {props.target === "" ? null : <Spacer modifiers={[width(8)]} />}
          {props.target === "" ? null : (
            <Text color={colours.muted} maxLines={1} style={{ typography: "bodyMedium" }}>
              {props.target}
            </Text>
          )}
        </Row>
        {props.percent < 0 ? null : (
          <Column modifiers={[fillMaxWidth()]}>
            <Spacer modifiers={[height(8)]} />
            <LinearProgressIndicator
              progress={props.percent / 100}
              color={colours.mark}
              trackColor={colours.track}
              modifiers={[fillMaxWidth(), height(10)]}
            />
            <Spacer modifiers={[height(4)]} />
          </Column>
        )}
        {props.rows.map((row) => (
          <Column key={row.label}>
            <Spacer modifiers={[height(8)]} />
            <Text color={colours.muted} maxLines={1} style={{ typography: "bodySmall" }}>
              {row.label}
            </Text>
            <Text
              color={colours.ink}
              maxLines={1}
              style={{ typography: "titleMedium", fontWeight: "600" }}
            >
              {row.value}
            </Text>
          </Column>
        ))}
        {props.actions.length === 0 ? null : (
          <Column>
            <Spacer modifiers={[height(12)]} />
            <Row>
              {props.actions.map((action) => (
                <Row key={action.key}>
                  <Row
                    verticalAlignment="center"
                    modifiers={[
                      height(48),
                      background(colours.tile),
                      cornerRadius(14),
                      openURL(action.url),
                      padding(6, 0, 6, 0),
                    ]}
                  >
                    <Image
                      source={{ uri: action.drawable }}
                      tint={colours.mark}
                      contentDescription={null}
                      modifiers={[size(20, 20)]}
                    />
                    <Spacer modifiers={[width(4)]} />
                    <Text
                      color={colours.ink}
                      maxLines={1}
                      style={{ typography: "labelMedium", fontWeight: "600" }}
                    >
                      {action.label}
                    </Text>
                  </Row>
                  <Spacer modifiers={[width(8)]} />
                </Row>
              ))}
            </Row>
            <Spacer modifiers={[height(4)]} />
          </Column>
        )}
        <Spacer modifiers={[height(4)]} />
        <Text color={colours.muted} maxLines={2} style={{ typography: "bodySmall" }}>
          {props.foot}
        </Text>
        {props.button === "" ? null : (
          <Column modifiers={[fillMaxWidth()]}>
            <Spacer modifiers={[height(8)]} />
            <Box
              contentAlignment="center"
              modifiers={[
                fillMaxWidth(),
                height(32),
                background(colours.button),
                cornerRadius(14),
                openURL(props.openUrl),
              ]}
            >
              <Text
                color={colours.onButton}
                style={{ typography: "labelLarge", fontWeight: "600" }}
              >
                {props.button}
              </Text>
            </Box>
          </Column>
        )}
      </Column>
    </Box>
  );
};

/** Made as this file loads, which tells the phone how to draw each widget. */
export const figureWidgets = {
  oneFigure: createWidget<FigureWidgetProps>(
    FIGURE_WIDGETS.oneFigure,
    FigureAndroid,
    FIGURES_RESTING.oneFigure,
  ),
  workTimer: createWidget<FigureWidgetProps>(
    FIGURE_WIDGETS.workTimer,
    FigureAndroid,
    FIGURES_RESTING.workTimer,
  ),
  savingsGoal: createWidget<FigureWidgetProps>(
    FIGURE_WIDGETS.savingsGoal,
    FigureAndroid,
    FIGURES_RESTING.savingsGoal,
  ),
  overview: createWidget<FigureWidgetProps>(
    FIGURE_WIDGETS.overview,
    FigureAndroid,
    FIGURES_RESTING.overview,
  ),
};
