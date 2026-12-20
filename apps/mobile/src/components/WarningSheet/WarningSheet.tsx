import { useMemo, useRef } from "react";
import type { ComponentRef, ReactNode } from "react";
import { AccessibilityInfo, findNodeHandle, View } from "react-native";
import { PHONE } from "../../copy/imports";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Screen } from "../Screen/Screen";
import { SheetModal } from "../SheetModal/SheetModal";
import { Text } from "../Text/Text";
import { createStyles } from "./WarningSheet.styles";

export interface WarningSheetProps {
  /** Shows the sheet while true. The parent sets it false in `onCancel`, and when the save ends. */
  visible: boolean;
  /** Names what is about to happen ("Delete 3 work log entries?"). */
  title: string;
  /** What it does, in plain words: the warning's lines and the values it changes. */
  children: ReactNode;
  /** Says what the button does ("Delete and save"), never "OK" or "Yes". */
  confirmLabel: string;
  /** Shown on the button while the save runs. */
  pendingLabel: string;
  /** The save is running: both buttons ignore presses, and the sheet cannot be dismissed. */
  pending?: boolean;
  /** What went wrong, shown in the sheet the person confirmed, which stays open. */
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
  /**
   * iOS only: called once the sheet has finished closing. A second sheet is opened from here, as
   * iOS drops a sheet presented while another is still closing.
   */
  onDismiss?: () => void;
  /** Defaults to "warning-sheet". */
  testID?: string;
}

/**
 * The warning before a change that is hard to see the end of (deleting records, changing the
 * business details every invoice prints): web's `ConfirmDialog` as a phone sheet, because its
 * lines and values do not fit a platform alert. The title, the warning and a danger button that
 * says what it does, with Cancel beside it. A screen reader starts on the title; the back button
 * and the swipe down count as Cancel, except while the save runs. Nothing is saved until the
 * confirm button is pressed.
 */
export function WarningSheet({
  visible,
  title,
  children,
  confirmLabel,
  pendingLabel,
  pending = false,
  error = null,
  onConfirm,
  onCancel,
  onDismiss,
  testID = "warning-sheet",
}: WarningSheetProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const motion = useMotionPreference();
  const titleRef = useRef<ComponentRef<typeof View>>(null);
  // Screen readers start on the title, so the person hears what the sheet is for.
  const focusTitle = () => {
    const node = titleRef.current ? findNodeHandle(titleRef.current) : null;
    if (node != null) {
      AccessibilityInfo.setAccessibilityFocus(node);
    }
  };
  return (
    <SheetModal
      visible={visible}
      animationType={motion.system || motion.chosen ? "none" : "slide"}
      presentationStyle="pageSheet"
      onRequestClose={pending ? undefined : onCancel}
      onShow={focusTitle}
      onDismiss={onDismiss}
      testID={testID}
    >
      <Screen sheet testID={`${testID}-screen`}>
        <View style={styles.base} accessibilityViewIsModal>
          <View ref={titleRef} accessible accessibilityRole="header" accessibilityLabel={title}>
            <Text textStyle="heading.md">{title}</Text>
          </View>
          <View style={styles.body}>{children}</View>
          {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
          <View style={styles.actions}>
            <Button
              label={pending ? pendingLabel : confirmLabel}
              variant="danger"
              pending={pending}
              testID={`${testID}-confirm`}
              onPress={onConfirm}
            />
            <Button
              label={PHONE.cancel}
              variant="secondary"
              disabled={pending}
              testID={`${testID}-cancel`}
              onPress={onCancel}
            />
          </View>
        </View>
      </Screen>
    </SheetModal>
  );
}
