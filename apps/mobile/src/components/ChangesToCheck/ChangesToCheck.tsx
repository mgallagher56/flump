import { useMemo, useState } from "react";
import { View } from "react-native";
import { OFFLINE_EDITS } from "../../copy/offline";
import { useRouteWideSide } from "../../navigation/routeColumn";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useWindowPageSides } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Screen } from "../Screen/Screen";
import { SheetModal } from "../SheetModal/SheetModal";
import { Text } from "../Text/Text";
import { createStyles } from "./ChangesToCheck.styles";

/** One value of a field that changed in both places, as each side holds it, ready to show. */
export interface ClashField {
  label: string;
  mine: string;
  theirs: string;
  /** A sum of money: drawn with tabular figures. */
  money?: boolean;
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
  /**
   * Drawn as its own box (online). False inside another notice's box (the offline notice), so the
   * page carries one notice, not two.
   */
  framed?: boolean;
  /** Defaults to "changes-to-check". */
  testID?: string;
}

/**
 * The changes made offline that need the person (11 December 2026): one changed on another device
 * too (both values, and which to keep), one whose row was deleted there, one Flump turned down, or
 * an add whose answer was lost. Nothing in it is sent until they choose. Above the page it is one
 * short line and a button, so it takes the same room at any text size; the changes open in a sheet
 * that scrolls, each with its own choices. Nothing shows when there are none.
 */
export function ChangesToCheck({
  items,
  framed = true,
  testID = "changes-to-check",
}: ChangesToCheckProps) {
  // With none left the banner and its sheet unmount, so the last choice closes the sheet and the
  // next change to check starts with it shut.
  if (items.length === 0) {
    return null;
  }
  return <ChangesBanner items={items} framed={framed} testID={testID} />;
}

function ChangesBanner({ items, framed, testID }: Required<ChangesToCheckProps>) {
  const theme = useTheme();
  // Above the page, lined up with the page's column.
  const { left, right } = useWindowPageSides(theme, useRouteWideSide());
  const styles = useMemo(() => createStyles(theme, { left, right }), [theme, left, right]);
  const motion = useMotionPreference();
  const [open, setOpen] = useState(false);
  const count = items.length;
  return (
    <View style={framed ? styles.box : styles.inline} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.sm">
        {OFFLINE_EDITS.checkTitle}
      </Text>
      <Text accessibilityLiveRegion="polite" testID={`${testID}-count`}>
        {OFFLINE_EDITS.toCheck(count)}
      </Text>
      <View style={styles.action}>
        <Button
          label={OFFLINE_EDITS.checkThem}
          variant="secondary"
          testID={`${testID}-open`}
          onPress={() => setOpen(true)}
        />
      </View>
      <SheetModal
        visible={open}
        animationType={motion.system || motion.chosen ? "none" : "slide"}
        presentationStyle="pageSheet"
        onRequestClose={() => setOpen(false)}
      >
        <Screen testID={`${testID}-sheet`} sheet>
          <View style={styles.list}>
            <Text accessibilityRole="header" textStyle="heading.md">
              {OFFLINE_EDITS.checkTitle}
            </Text>
            {items.map((item) => (
              <View key={item.id} style={styles.item} testID={`${testID}-${item.id}`}>
                <Text accessibilityLiveRegion="polite">{item.message}</Text>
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
                      <Text tabular={field.money} color="primary">
                        {field.mine}
                      </Text>
                    </Text>
                    <Text color="secondary">
                      {OFFLINE_EDITS.savedElsewhere}:{" "}
                      <Text tabular={field.money} color="primary">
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
            <Button
              label={OFFLINE_EDITS.closeCheck}
              variant="ghost"
              flush="wide"
              testID={`${testID}-close`}
              onPress={() => setOpen(false)}
            />
          </View>
        </Screen>
      </SheetModal>
    </View>
  );
}
