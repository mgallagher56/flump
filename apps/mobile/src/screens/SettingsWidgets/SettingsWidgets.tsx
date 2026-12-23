import type { QuickActionKey } from "@flump/api-contract";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { useWidgetFigures } from "../../auth/SessionProvider";
import { Card } from "../../components/Card/Card";
import { FormField } from "../../components/FormField/FormField";
import { Screen } from "../../components/Screen/Screen";
import { SelectField } from "../../components/SelectField/SelectField";
import { Switch } from "../../components/Switch/Switch";
import { Text } from "../../components/Text/Text";
import { WidgetPreview } from "../../components/WidgetPreview/WidgetPreview";
import { FIGURE_WIDGETS_COPY, WIDGET_SETTINGS_COPY } from "../../copy/homeWidgets";
import { quickActionLabel } from "../../navigation/quickActions";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import {
  figureViews,
  overviewButtons,
  WIDGET_FIGURE_LABELS,
  WIDGET_FIGURES,
} from "../../widgets/figureContent";
import type { WidgetChoices, WidgetFigure } from "../../widgets/figureContent";
import type { FigureView, FigureWidget } from "../../widgets/figureResting";
import { useWidgetFiguresState } from "../../widgets/useWidgetFiguresSync";
import { createStyles } from "./SettingsWidgets.styles";

const C = WIDGET_SETTINGS_COPY;
/** The first goal, whichever it is: stored as no pick, so it needs a value of its own here. */
const FIRST_GOAL = "first";

const FIGURE_OPTIONS = WIDGET_FIGURES.map((value) => ({
  value,
  label: WIDGET_FIGURE_LABELS[value],
}));

interface PickProps<T extends string> {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  testID: string;
  onChange: (value: T) => void;
}

function Pick<T extends string>({ label, value, options, testID, onChange }: PickProps<T>) {
  return (
    <FormField label={label}>
      <SelectField<T>
        label={label}
        options={options}
        value={value}
        testID={testID}
        onChange={onChange}
      />
    </FormField>
  );
}

/**
 * Settings, Home screen (F4; owner, 23 December 2026: "Off at first, hidden with App lock"): one switch
 * that lets figures onto the home screen, then each widget as it reads now with its choices. The
 * choices stay on this phone and are forgotten at sign-out.
 */
export function SettingsWidgets() {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const figures = useWidgetFigures();
  const { choices, gate, day, money } = useWidgetFiguresState(figures);
  const views = figureViews(gate, choices, day, money);
  // Turned on a moment ago and still being read: the words would say Hidden, which is not so.
  const reading = gate === "open" && money === null;
  const choose = (changes: Partial<WidgetChoices>) => void figures?.choose(changes);
  const actions = day?.actions ?? [];
  const [first, second] = overviewButtons(choices, actions);
  const actionOptions = (other: QuickActionKey | undefined) =>
    actions
      .filter((key) => key !== other)
      .map((value) => ({ value, label: quickActionLabel(value) }));
  const goals = money?.goals ?? [];

  const section = (widget: FigureWidget, view: FigureView, controls: ReactNode) => (
    <Card style={styles.section} testID={`widget-${widget}`}>
      <Text accessibilityRole="header" textStyle="heading.sm">
        {FIGURE_WIDGETS_COPY[widget].title}
      </Text>
      {reading ? null : (
        <WidgetPreview
          name={FIGURE_WIDGETS_COPY[widget].title}
          view={view}
          hero={widget === "oneFigure"}
          testID={`widget-${widget}-preview`}
        />
      )}
      {controls}
    </Card>
  );
  const figurePick = (
    key: "oneFigure" | "overviewMain" | "overviewSecond",
    label: string,
    not?: WidgetFigure,
  ) => (
    <Pick
      label={label}
      value={choices[key]}
      options={FIGURE_OPTIONS.filter(({ value }) => value !== not)}
      testID={`widget-pick-${key}`}
      onChange={(value) => choose({ [key]: value })}
    />
  );

  return (
    <Screen edges={["right", "bottom", "left"]} testID="settings-widgets">
      <Card style={styles.section}>
        <Switch
          label={C.show}
          hint={C.showHint}
          value={choices.figures}
          testID="widget-figures-switch"
          onValueChange={(next) => choose({ figures: next })}
        />
        <Text textStyle="body.sm" color="secondary" testID="widget-hidden-rule">
          {gate === "hidden" ? C.hiddenNow : C.hiddenRule}
        </Text>
        <Text textStyle="body.sm" color="secondary">
          {C.stays}
        </Text>
        <Text textStyle="body.sm" color="secondary">
          {C.add}
        </Text>
      </Card>
      {choices.figures ? (
        <>
          {section("oneFigure", views.oneFigure, figurePick("oneFigure", C.figure))}
          {section(
            "workTimer",
            views.workTimer,
            <>
              <Text textStyle="body.sm" color="secondary">
                {C.timerHint}
              </Text>
              <Switch
                label={C.clientName}
                hint={C.clientNameHint}
                value={choices.clientName}
                testID="widget-client-name"
                onValueChange={(clientName) => choose({ clientName })}
              />
            </>,
          )}
          {section(
            "savingsGoal",
            views.savingsGoal,
            <>
              {goals.length > 1 ? (
                <Pick
                  label={C.goal}
                  value={goals.find(({ id }) => id === choices.goalId)?.id ?? FIRST_GOAL}
                  options={[
                    { value: FIRST_GOAL, label: C.firstGoal },
                    ...goals.map(({ id, name }) => ({ value: id, label: name })),
                  ]}
                  testID="widget-pick-goal"
                  onChange={(value) => choose({ goalId: value === FIRST_GOAL ? null : value })}
                />
              ) : null}
              <Switch
                label={C.goalName}
                hint={C.goalNameHint}
                value={choices.goalName}
                testID="widget-goal-name"
                onValueChange={(goalName) => choose({ goalName })}
              />
            </>,
          )}
          {section(
            "overview",
            views.overview,
            <>
              {figurePick("overviewMain", C.mainFigure, choices.overviewSecond)}
              {figurePick("overviewSecond", C.secondFigure, choices.overviewMain)}
              {first ? (
                <Pick
                  label={C.firstButton}
                  value={first}
                  options={actionOptions(second)}
                  testID="widget-pick-first-button"
                  onChange={(firstButton) => choose({ firstButton, secondButton: second ?? null })}
                />
              ) : null}
              {first && second ? (
                <Pick
                  label={C.secondButton}
                  value={second}
                  options={actionOptions(first)}
                  testID="widget-pick-second-button"
                  onChange={(secondButton) => choose({ firstButton: first, secondButton })}
                />
              ) : null}
            </>,
          )}
        </>
      ) : null}
    </Screen>
  );
}
