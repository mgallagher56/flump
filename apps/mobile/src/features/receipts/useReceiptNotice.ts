import { useEffect } from "react";
import { AccessibilityInfo } from "react-native";

/**
 * Why the receipt of something that saved did not save, in web's words: an error, or Flump Plus's
 * note. It stays on the page (a toast would go before it is read) until the next save.
 */
export interface ReceiptNotice {
  tone: "danger" | "info";
  message: string;
}

/**
 * The notice shows after the sheet closes, at the top of a page that may be scrolled away: a screen
 * reader is told what it says, and the page scrolls up to it. Each save sets a new notice object,
 * so the same words are read again.
 */
export function useReceiptNoticeShown(notice: ReceiptNotice | null, show: () => void) {
  useEffect(() => {
    if (notice) {
      AccessibilityInfo.announceForAccessibility(notice.message);
      show();
    }
  }, [notice, show]);
}
