import { QUICK_ACTION_LABELS } from "@flump/api-contract";
import type { QuickActionKey } from "@flump/api-contract";
import { useMemo } from "react";
import type { ComponentRef, Ref } from "react";
import { ScrollView, View } from "react-native";
import { QUICK_ACTIONS_MENU } from "../../copy/navigation";
import type { IconName } from "../../navigation/navItems";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { ListRow } from "../ListRow/ListRow";
import { Text } from "../Text/Text";
import { createStyles } from "./QuickActionsMenu.styles";

/** Each quick action's glyph: the plus for an add, as web's main actions. */
const QUICK_ACTION_ICON: Readonly<Record<QuickActionKey, IconName>> = {
  addAccount: "plus",
  addExpense: "plus",
  logWork: "briefcase",
  checkIn: "clipboard-list",
  addDebt: "plus",
  addPensionPot: "plus",
  addSavingsAccount: "plus",
};

export interface QuickActionsMenuProps {
  /** The page's own main actions ("On this page"); the section is left out when there are none. */
  pageActions: ReadonlyArray<{ readonly id: string; readonly label: string }>;
  /** "Your quick actions", already resolved; the section is left out when there are none. */
  quickActions: ReadonlyArray<QuickActionKey>;
  onPageAction: (id: string) => void;
  onQuickAction: (key: QuickActionKey) => void;
  /**
   * "Choose quick actions": Settings at the picker. Left out inside a business, whose menu holds
   * its own adds alone.
   */
  onChoose?: () => void;
  onClose: () => void;
  /** The title, so the plus can move a screen reader's focus into the menu when it opens. */
  titleRef?: Ref<ComponentRef<typeof View>>;
}

/**
 * The plus's menu (Marc, 10 Dec 2026 build spec, web's phone menu): "On this page" with the page's
 * own main actions, "Your quick actions" with the person's picks, then "Choose quick actions". A
 * card that scrolls inside at large text. The plus (`QuickActionsButton`) places it and closes it.
 */
export function QuickActionsMenu({
  pageActions,
  quickActions,
  onPageAction,
  onQuickAction,
  onChoose,
  onClose,
  titleRef,
}: QuickActionsMenuProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.panel} testID="quick-actions-menu">
      <View style={styles.header}>
        <View
          ref={titleRef}
          accessible
          accessibilityRole="header"
          accessibilityLabel={QUICK_ACTIONS_MENU.title}
          style={styles.title}
        >
          <Text textStyle="heading.sm">{QUICK_ACTIONS_MENU.title}</Text>
        </View>
        <Button
          label={QUICK_ACTIONS_MENU.close}
          variant="ghost"
          size="sm"
          testID="quick-actions-close"
          onPress={onClose}
        />
      </View>
      <ScrollView contentContainerStyle={styles.list}>
        {pageActions.length > 0 ? (
          <View style={styles.section} testID="quick-actions-on-page">
            {onChoose ? (
              <Text
                accessibilityRole="header"
                textStyle="label.sm"
                color="secondary"
                style={styles.sectionHeading}
              >
                {QUICK_ACTIONS_MENU.onThisPage}
              </Text>
            ) : null}
            {pageActions.map((action) => (
              <ListRow
                key={action.id}
                label={action.label}
                icon="plus"
                accessibilityRole="button"
                testID={`quick-actions-page-${action.id}`}
                onPress={() => onPageAction(action.id)}
              />
            ))}
          </View>
        ) : null}
        {quickActions.length > 0 ? (
          <View style={styles.section} testID="quick-actions-yours">
            <Text
              accessibilityRole="header"
              textStyle="label.sm"
              color="secondary"
              style={styles.sectionHeading}
            >
              {QUICK_ACTIONS_MENU.yours}
            </Text>
            {quickActions.map((key) => (
              <ListRow
                key={key}
                label={QUICK_ACTION_LABELS[key]}
                icon={QUICK_ACTION_ICON[key]}
                accessibilityRole="button"
                testID={`quick-actions-item-${key}`}
                onPress={() => onQuickAction(key)}
              />
            ))}
          </View>
        ) : null}
        {onChoose ? (
          <View style={styles.choose}>
            <ListRow
              label={QUICK_ACTIONS_MENU.choose}
              icon="settings"
              testID="quick-actions-choose"
              onPress={onChoose}
            />
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}
