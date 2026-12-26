import { Platform, Share } from "react-native";
import type { ShareContent } from "react-native";

const OPENS_WITHIN_MS = 1000;
const CLOSES_WITHIN_MS = 1000;

let open = 0;
let openedAt = 0;
let closingTouchAt: number | null = null;

export async function whileShareSheetIsOpen<T>(show: () => Promise<T>): Promise<T> {
  if (Platform.OS !== "ios") {
    return show();
  }
  openedAt = Date.now();
  closingTouchAt = null;
  open += 1;
  try {
    return await show();
  } finally {
    open -= 1;
  }
}

export const shareWords = (content: ShareContent) =>
  whileShareSheetIsOpen(() => Share.share(content));

export function isTouchForShareSheet(): boolean {
  if (open === 0) {
    return false;
  }
  const now = Date.now();
  if (now - openedAt < OPENS_WITHIN_MS) {
    return true;
  }
  closingTouchAt ??= now;
  return now - closingTouchAt < CLOSES_WITHIN_MS;
}
