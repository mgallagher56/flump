import { useMemo } from "react";
import { View } from "react-native";
import { WIDGET_SETTINGS_COPY } from "../../copy/homeWidgets";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import type { FigureView } from "../../widgets/figureResting";
import { Text } from "../Text/Text";
import { createStyles } from "./WidgetPreview.styles";

export interface WidgetPreviewProps {
  /** The widget's name, for a screen reader. */
  name: string;
  /** The words the widget itself is handed. */
  view: FigureView;
  /** One figure stands on the hero's colour, as on the home screen. */
  hero?: boolean;
  testID?: string;
}

/**
 * A home screen widget as it reads now, on its settings page. It draws the widget's own words, so
 * it says "Off" and "Hidden" exactly when the home screen does. A picture: nothing in it presses.
 */
export function WidgetPreview({ name, view, hero = false, testID }: WidgetPreviewProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const words = [
    view.title,
    [view.value, view.target].filter(Boolean).join(" "),
    ...view.rows.map((row) => `${row.label}: ${row.value}`),
    ...view.actions.map((action) => action.label),
    view.button,
    view.foot,
  ].filter(Boolean);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${WIDGET_SETTINGS_COPY.previewLabel(name)}. ${words.join(". ")}`}
      style={[styles.widget, hero ? styles.hero : null]}
      testID={testID}
    >
      <Text textStyle="label.md">{view.title}</Text>
      <Text textStyle="heading.lg" tabular>
        {view.value}
      </Text>
      {view.target ? (
        <Text textStyle="body.sm" color="secondary" tabular>
          {view.target}
        </Text>
      ) : null}
      {view.percent < 0 ? null : (
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${view.percent}%` }]} testID="widget-preview-fill" />
        </View>
      )}
      {view.rows.map((row) => (
        <View key={row.label} style={styles.row}>
          <Text textStyle="body.sm" color="secondary">
            {row.label}
          </Text>
          <Text textStyle="label.md" tabular>
            {row.value}
          </Text>
        </View>
      ))}
      {view.actions.length > 0 ? (
        <View style={styles.actions}>
          {view.actions.map((action) => (
            <View key={action.key} style={styles.action}>
              <Text textStyle="label.md">{action.label}</Text>
            </View>
          ))}
        </View>
      ) : null}
      <Text textStyle="body.sm" color="secondary">
        {view.foot}
      </Text>
      {view.button ? (
        <View style={styles.action}>
          <Text textStyle="label.md">{view.button}</Text>
        </View>
      ) : null}
    </View>
  );
}
