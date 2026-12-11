import { useMemo } from "react";
import { View } from "react-native";
import { OFFLINE_EDITS } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Text } from "../Text/Text";
import { createStyles } from "./ChangesToCheck.styles";

/** One value of a field that changed in both places, as each side holds it, ready to show. */
export interface ClashField {
  label: string;
  mine: string;
  theirs: string;
}

/** One change kept on the phone that Flump could not take as it is, with the person's choices. */
export interface ChangeToCheck {
  id: string;
  /** What happened and what to do, in one or two plain sentences. */
  message: string;
  /** A clash: the fields changed in both places. */
  fields?: ReadonlyArray<ClashField>;
  /** The first is the main choice; the last never removes anything the person cannot get back. */
  actions: ReadonlyArray<{ label: string; onPress: () => void }>;
}

export interface ChangesToCheckProps {
  items: ReadonlyArray<ChangeToCheck>;
  /** Defaults to "changes-to-check". */
  testID?: string;
}

/**
 * The changes made offline that need the person (11 December 2026): one changed on another device
 * too (both values, and which to keep), one whose row was deleted there, one Flump turned down, or
 * an add whose answer was lost. Nothing in it is sent until they choose. Shown above the page while
 * any is left; nothing when there are none. One at a time, the oldest first (the order they are
 * sent in), with a count of the rest, so the box stays small above the page at 200% text.
 */
export function ChangesToCheck({ items, testID = "changes-to-check" }: ChangesToCheckProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  if (items.length === 0) {
    return null;
  }
  return (
    <View style={styles.box} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.sm">
        {OFFLINE_EDITS.checkTitle}
      </Text>
      {items.slice(0, 1).map((item) => (
        <View key={item.id} style={styles.item} testID={`${testID}-${item.id}`}>
          <Text>{item.message}</Text>
          {item.fields?.map((field) => (
            <View
              key={field.label}
              style={styles.field}
              accessible
              accessibilityLabel={`${field.label}. ${OFFLINE_EDITS.onThisPhone}: ${field.mine}. ${OFFLINE_EDITS.savedElsewhere}: ${field.theirs}.`}
            >
              <Text textStyle="label.md">{field.label}</Text>
              <Text color="secondary">
                {OFFLINE_EDITS.onThisPhone}:{" "}
                <Text tabular color="primary">
                  {field.mine}
                </Text>
              </Text>
              <Text color="secondary">
                {OFFLINE_EDITS.savedElsewhere}:{" "}
                <Text tabular color="primary">
                  {field.theirs}
                </Text>
              </Text>
            </View>
          ))}
          <View style={styles.actions}>
            {item.actions.map((action, index) => (
              <Button
                key={action.label}
                label={action.label}
                variant={index === 0 ? "secondary" : "ghost"}
                testID={`${testID}-${item.id}-action-${index}`}
                onPress={action.onPress}
              />
            ))}
          </View>
        </View>
      ))}
      {items.length > 1 ? (
        <Text color="secondary" testID={`${testID}-more`}>
          {OFFLINE_EDITS.moreToCheck(items.length - 1)}
        </Text>
      ) : null}
    </View>
  );
}
