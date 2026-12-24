import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

/** The phone's last answer, so what is drawn later starts from it, not from "off". */
let lastKnown = false;

/** Whether VoiceOver or TalkBack is on, kept up to date while the component is mounted. */
export function useScreenReaderOn(): boolean {
  const [on, setOn] = useState(lastKnown);
  useEffect(() => {
    let live = true;
    const hear = (enabled: boolean) => {
      lastKnown = enabled;
      setOn(enabled);
    };
    AccessibilityInfo.isScreenReaderEnabled()
      .then((enabled) => {
        if (live) {
          hear(enabled);
        }
      })
      .catch(() => {
        // Unknown: a change event still sets it.
      });
    const subscription = AccessibilityInfo.addEventListener("screenReaderChanged", hear);
    return () => {
      live = false;
      subscription.remove();
    };
  }, []);
  return on;
}
