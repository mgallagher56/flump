import { useContext, useEffect, useEffectEvent, useMemo } from "react";
import { AccessibilityInfo, View } from "react-native";
import { OFFLINE_EDITS } from "../../copy/offline";
import { useAllSent } from "../../device/changesWait";
import { FloatOverPageContext, useFloatOverPage } from "../../device/floatOverPage";
import { savedHaptic } from "../../device/haptics";
import { useScreenReaderOn } from "../../device/useScreenReaderOn";
import { useShownFor } from "../../device/useShownFor";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { createStyles } from "./Toast.styles";

/** As web's Toast: a short message goes after 5 seconds, one over 80 characters stays to be read. */
export const TOAST_MS = 5000;
const LONG_TEXT_CHARS = 80;

export type ToastTone = "done" | "notice";

export interface ToastProps {
  /** What just happened, in one plain sentence. `null` shows nothing. */
  message: string | null;
  /** `inline` sits in the flow of the screen, if it stays; `overlay` adds elevation for `Screen`'s `overlay` slot. */
  placement?: "inline" | "overlay";
  /**
   * `done` (default) is green, with the success tap. `notice` for something that was not done or
   * happened elsewhere. An edit kept until the phone is back online is always a notice, and
   * goes once it has been sent. Any other notice stays until the caller takes it away.
   */
  tone?: ToastTone;
  /** Something done that is worth keeping on the page ("Kept 3 figures"), as web keeps it. */
  stays?: boolean;
  /** Told when the message has gone by itself, so a caller can close the overlay it drew it in. */
  onGone?: () => void;
  /** Told when a message is drawn in the page, not floating, so a caller can bring it into view. */
  onInPage?: () => void;
  testID?: string;
}

/**
 * A quiet status message, green as web's saved states are, with no motion. Something done goes away
 * by itself after `TOAST_MS`, and until then floats over the foot of its page, so the page never
 * moves. What stays sits where it is put (`inline`, the default), or floats via `Screen`'s
 * `overlay` prop (`overlay`). It is read out once when a new message arrives, by an announcement on
 * both platforms: a live region would make Android say it twice, and one on a view that has only
 * just appeared is not reliably read. A success also gives the phone's light success tap
 * (CROSS-PLATFORM section 5).
 */
export function Toast({
  message,
  placement = "inline",
  tone = "done",
  stays = false,
  onGone,
  onInPage,
  testID,
}: ToastProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const shown = message === OFFLINE_EDITS.kept ? "notice" : tone;

  useEffect(() => {
    if (message) {
      AccessibilityInfo.announceForAccessibility(message);
      if (shown === "done") {
        savedHaptic();
      }
    }
  }, [message, shown]);

  // A screen reader can be on the message, so it is not taken away from under it (UX-GUIDELINES E3).
  const readerOn = useScreenReaderOn();
  const goes =
    shown === "done" &&
    !stays &&
    !readerOn &&
    message !== null &&
    message.length <= LONG_TEXT_CHARS;
  // "It is sent once Flump can be reached" is wrong once it has been sent, so then it goes too,
  // even with a screen reader on: that is not a time limit on reading it, it is no longer true.
  const allSent = useAllSent();
  const wasSent = message === OFFLINE_EDITS.kept && allSent;
  const onShow = useShownFor(message, goes || wasSent ? TOAST_MS : null, onGone);

  // What goes by itself floats, or the page would move up under a thumb when it went.
  const page = useContext(FloatOverPageContext);
  const floats = goes && placement === "inline" && page !== null;
  const box = useMemo(
    () =>
      message && onShow ? (
        <View
          accessible
          // React Native has no "status" role on native; "summary" is the nearest it accepts.
          accessibilityRole="summary"
          style={[
            styles.base,
            styles[shown],
            placement === "overlay" || floats ? styles.overlay : null,
          ]}
          testID={testID}
        >
          <Text>{message}</Text>
        </View>
      ) : null,
    [message, onShow, styles, shown, placement, floats, testID],
  );
  useFloatOverPage(floats ? box : null);

  const tellInPage = useEffectEvent(() => onInPage?.());
  useEffect(() => {
    if (message && onShow && !floats) {
      tellInPage();
    }
  }, [message, onShow, floats]);

  return floats ? null : box;
}
