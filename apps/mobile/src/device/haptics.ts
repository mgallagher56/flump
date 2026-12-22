import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

/** Android 11: the first with feedback constants of its own for a success and an error. */
const CONFIRM_FROM_API = 30;
/** The plain light tap every Android has; also what an older one gives for a success or an error. */
const CLICK = Haptics.AndroidHaptics.Context_Click;

/**
 * The app's light haptics (CROSS-PLATFORM section 5): one for something saved, one for a choice
 * made, one for a problem. Both phones follow the person's own touch feedback setting: Android's covers the
 * system's own feedback constants, used here. A device with no haptics does nothing.
 */
const play = (ios: () => Promise<void>, android: Haptics.AndroidHaptics): void => {
  const played =
    Platform.OS === "android"
      ? Haptics.performAndroidHapticsAsync(
          Number(Platform.Version) < CONFIRM_FROM_API ? CLICK : android,
        )
      : ios();
  void played.catch(() => undefined);
};

/** A change is saved, sent or done: the moment its message shows. */
export const savedHaptic = (): void =>
  play(
    () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
    Haptics.AndroidHaptics.Confirm,
  );

/** A choice is made: a switch or an option in a list. */
export const selectionHaptic = (): void => play(() => Haptics.selectionAsync(), CLICK);

/** Something went wrong, at the moment its message shows. */
export const problemHaptic = (): void =>
  play(
    () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
    Haptics.AndroidHaptics.Reject,
  );
