import { useEffect, useMemo, useRef, useState } from "react";
import type { ComponentRef } from "react";
import { Alert, Platform, ScrollView, View } from "react-native";
import { focusScreenReader } from "../../device/focusScreenReader";
import { useExampleInstead } from "../../navigation/exampleMode";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Pressable } from "../Pressable/Pressable";
import { SheetWindow } from "../SheetModal/SheetWindow";
import { Text } from "../Text/Text";
import { createStyles } from "./ConfirmDialog.styles";

export interface ConfirmDialogProps {
  /** Shows the dialog while true. The parent sets it false in `onConfirm` and `onCancel`. */
  visible: boolean;
  /** Names the thing ("Sign out of Flump?"). */
  title: string;
  /** The consequence, in plain words. */
  message: string;
  /** Says what the button does ("Sign out"), never "OK" or "Yes". */
  confirmLabel: string;
  /** Defaults to "Cancel". */
  cancelLabel?: string;
  /** `destructive` makes the button red: iOS's destructive role, our danger button on Android. Defaults to `destructive`. */
  tone?: "destructive" | "default";
  onConfirm: () => void;
  onCancel: () => void;
}

type Answerable = Required<ConfirmDialogProps>;

/** iOS: the platform's own alert, drawn by the system, so nothing is rendered here. */
function PlatformAlert({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel,
  tone,
  onConfirm,
  onCancel,
}: Answerable) {
  // The latest handlers, so a re-render while the alert is open does not show it again.
  const handlers = useRef({ onConfirm, onCancel });
  handlers.current = { onConfirm, onCancel };
  useEffect(() => {
    if (!visible) {
      return;
    }
    // One answer per showing: a second callback (dismiss after a press) is ignored.
    let answered = false;
    const answer = (confirmed: boolean) => {
      if (answered) {
        return;
      }
      answered = true;
      if (confirmed) {
        handlers.current.onConfirm();
      } else {
        handlers.current.onCancel();
      }
    };
    Alert.alert(
      title,
      message,
      [
        { text: cancelLabel, style: "cancel", onPress: () => answer(false) },
        { text: confirmLabel, style: tone, onPress: () => answer(true) },
      ],
      { cancelable: true, onDismiss: () => answer(false) },
    );
  }, [visible, title, message, confirmLabel, cancelLabel, tone]);
  return null;
}

/**
 * Android: our own dialog. The system's alert there takes no colours or corners from the app, so it
 * was a white square box whose Delete looked the same as its Cancel (owner, 22 December 2026).
 * Mounted afresh for each showing.
 */
function FlumpDialog({
  title,
  message,
  confirmLabel,
  cancelLabel,
  tone,
  onConfirm,
  onCancel,
}: Omit<Answerable, "visible">) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const motion = useMotionPreference();
  const titleRef = useRef<ComponentRef<typeof View>>(null);
  // One answer per showing, and any answer closes it, as the system's alert does: it never waits
  // for the parent, so it cannot stay up with dead buttons.
  const [open, setOpen] = useState(true);
  const answered = useRef(false);
  const answer = (handler: () => void) => () => {
    if (!answered.current) {
      answered.current = true;
      setOpen(false);
      handler();
    }
  };
  // TalkBack starts on the title, so the person hears what the dialog asks.
  const focusTitle = () => focusScreenReader(titleRef.current);
  return (
    <SheetWindow
      visible={open}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType={motion.system || motion.chosen ? "none" : "fade"}
      onRequestClose={answer(onCancel)}
      onLinkClose={answer(onCancel)}
      onShow={focusTitle}
      testID="confirm-dialog"
    >
      <View style={styles.page}>
        {/* A tap outside cancels. Not for TalkBack or a keyboard, which have the Cancel button. */}
        <Pressable
          accessible={false}
          focusable={false}
          style={styles.scrim}
          testID="confirm-dialog-scrim"
          onPress={answer(onCancel)}
        >
          {null}
        </Pressable>
        <View style={styles.card} accessibilityViewIsModal testID="confirm-dialog-card">
          <ScrollView style={styles.words} contentContainerStyle={styles.wordsContent}>
            <View ref={titleRef} accessible accessibilityRole="header" accessibilityLabel={title}>
              <Text textStyle="heading.md">{title}</Text>
            </View>
            <Text color="secondary">{message}</Text>
          </ScrollView>
          <View style={styles.actions}>
            <Button
              label={cancelLabel}
              variant="secondary"
              testID="confirm-dialog-cancel"
              onPress={answer(onCancel)}
            />
            <Button
              label={confirmLabel}
              variant={tone === "destructive" ? "danger" : "primary"}
              testID="confirm-dialog-confirm"
              onPress={answer(onConfirm)}
            />
          </View>
        </View>
      </View>
    </SheetWindow>
  );
}

/**
 * The confirmation before an action that is hard to undo (plan section 2; CROSS-PLATFORM section
 * 4): title, consequence, Cancel and a button that says what it does. The platform's own alert on
 * iOS, our dialog on Android. Android's back button or a tap outside counts as Cancel.
 */
export function ConfirmDialog({
  visible,
  cancelLabel = "Cancel",
  tone = "destructive",
  ...props
}: ConfirmDialogProps) {
  const words = { cancelLabel, tone, ...props };
  // What it would confirm is a change, which an example does not take.
  const shown = !useExampleInstead(visible, props.onCancel) && visible;
  if (Platform.OS === "android") {
    return shown ? <FlumpDialog {...words} /> : null;
  }
  return <PlatformAlert visible={shown} {...words} />;
}
