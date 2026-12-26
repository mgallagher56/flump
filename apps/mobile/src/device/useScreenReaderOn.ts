import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

/** The phone's last answer, so what is drawn later starts from it, not from "off". */
let lastKnown = false;

/** Whether VoiceOver or TalkBack is on, kept up to date while the component is mounted. */
export function useScreenReaderOn(): boolean {
  const [on, setOn] = useState(lastKnown);
  useEffect(() => {
    const hear = (enabled: boolean) => {
      lastKnown = enabled;
      setOn(enabled);
    };
    AccessibilityInfo.isScreenReaderEnabled()
      .then(hear)
      .catch(() => {
        // Unknown: a change event still sets it.
      });
    const subscription = AccessibilityInfo.addEventListener("screenReaderChanged", hear);
    return () => subscription.remove();
  }, []);
  return on;
}
