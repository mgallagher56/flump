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
 *
 * Android grows the words with the phone's text size, never the widget, and shrinks nothing to fit.
 * So each size here stops growing (`upTo`, in dp) where its longest words would no longer fit, and
 * the timer's button stands on the lower edge, where no words can push it off. At the largest sizes
 * the timer keeps its time and button, and leaves out its name and note; Overview leaves out the
 * next check-in and the buttons' icons, so that every figure and what it leaves out still shows.
 */
const FigureAndroid = (props: FigureWidgetProps, environment: WidgetEnvironment) => {
  "widget";
  const colours = environment.colorScheme === "dark" ? props.dark : props.light;
  const large = props.rows.length > 0;
  const small = !large && props.percent < 0;
  const timer = props.button !== "";
  const long = props.value.length > 8;
  const { sizes } = props;
  const crowded = props.textScale >= 1.5;
  const rows = crowded ? props.rows.slice(0, 1) : props.rows;
  const upTo = (size: number, most: number) => Math.min(size, most / props.textScale);
  // Never a key named "value": the build takes `.value` in a style for an animation and breaks it.
  const letters = {
    figure: timer
      ? upTo(sizes.md, 21)
      : large
        ? upTo(sizes["3xl"], long ? 28 : 48)
        : upTo(sizes.xl, small && long ? 24 : 40),
    note: upTo(sizes.xs, small ? 19 : 20),
    target: upTo(sizes.sm, 20),
    button: upTo(sizes.sm, 20),
    label: upTo(sizes.xs, 20),
    row: upTo(sizes.md, 21),
    action: upTo(sizes.xs, 18),
  };
  return (
    <Box
      contentAlignment={timer ? "topStart" : "centerStart"}
      modifiers={[
        fillMaxSize(),
        background(colours.card),
        cornerRadius(24),
        openURL(props.openUrl),
        paddingAll(12),
      ]}
    >
      <Column modifiers={[fillMaxWidth()]}>
        {timer && crowded && long ? null : (
          <Column>
            <Text
              color={colours.ink}
              maxLines={1}
              style={{ fontSize: letters.note, fontWeight: "600" }}
            >
              {props.title}
            </Text>
            <Spacer modifiers={[height(4)]} />
          </Column>
        )}
        <Row verticalAlignment="bottom">
          <Text
            color={colours.figure}
            maxLines={timer ? 2 : 3}
            style={{
              fontSize: letters.figure,
              fontWeight: "700",
            }}
          >
            {props.value}
          </Text>
          {props.target === "" ? null : <Spacer modifiers={[width(8)]} />}
          {props.target === "" ? null : (
            <Text color={colours.muted} maxLines={1} style={{ fontSize: letters.target }}>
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
        {rows.map((row) => (
          <Column key={row.label}>
            <Spacer modifiers={[height(8)]} />
            <Text color={colours.muted} maxLines={1} style={{ fontSize: letters.label }}>
              {row.label}
            </Text>
            <Text
              color={colours.ink}
              maxLines={1}
              style={{ fontSize: letters.row, fontWeight: "600" }}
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
                    {crowded ? null : (
                      <Row>
                        <Image
                          source={{ uri: action.drawable }}
                          tint={colours.mark}
                          contentDescription={null}
                          modifiers={[size(20, 20)]}
                        />
                        <Spacer modifiers={[width(4)]} />
                      </Row>
                    )}
                    <Text
                      color={colours.ink}
                      maxLines={1}
                      style={{ fontSize: letters.action, fontWeight: "600" }}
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
        {timer && crowded ? null : (
          <Column>
            <Spacer modifiers={[height(4)]} />
            <Text color={colours.muted} maxLines={2} style={{ fontSize: letters.note }}>
              {props.foot}
            </Text>
          </Column>
        )}
      </Column>
      {timer ? (
        <Box contentAlignment="bottomCenter" modifiers={[fillMaxSize()]}>
          <Column modifiers={[fillMaxWidth(), background(colours.card)]}>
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
                maxLines={1}
                style={{ fontSize: letters.button, fontWeight: "600" }}
              >
                {props.button}
              </Text>
            </Box>
          </Column>
        </Box>
      ) : null}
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
