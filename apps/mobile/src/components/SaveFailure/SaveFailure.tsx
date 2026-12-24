import { useEffect, useRef } from "react";
import { AccessibilityInfo } from "react-native";
import { problemHaptic } from "../../device/haptics";
import { useExample } from "../../navigation/exampleMode";
import { useShowInPage } from "../../navigation/showInPage";
import { Text } from "../Text/Text";
import type { TextRef } from "../Text/Text";

export interface SaveFailureProps {
  /** Why it was not saved. Nothing shows without one; clear it when the next save starts. */
  message: string | null | undefined;
  testID?: string;
}

/**
 * Why a control that saves straight away went back to how it was, under the control. The line can
 * land below the screen's edge (a long hint, 200% text), so when it appears the page scrolls just
 * far enough to show it, with the phone's error tap. It is read out by an announcement on both
 * platforms, as `Toast`: a live region that has only just appeared, or is off the screen, is not
 * reliably read. In an example the notice has already said that nothing is saved.
 */
export function SaveFailure({ message, testID }: SaveFailureProps) {
  const example = useExample();
  return message && !example ? <Line key={message} message={message} testID={testID} /> : null;
}

function Line({ message, testID }: { message: string; testID?: string }) {
  const line = useRef<TextRef>(null);
  const showInPage = useShowInPage();
  // The page's way to show it changes as the page is laid out; the line is shown once.
  const show = useRef(showInPage);
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(message);
    problemHaptic();
    if (line.current) {
      show.current(line.current);
    }
  }, [message]);
  return (
    <Text ref={line} textStyle="body.sm" color="danger" testID={testID}>
      {message}
    </Text>
  );
}
