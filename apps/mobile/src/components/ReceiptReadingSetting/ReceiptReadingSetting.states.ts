import type { ReceiptReadingClient } from "../../data/receiptReading";
import type { ReceiptReadingSettingProps } from "./ReceiptReadingSetting";

/** A client that reads one opt-in and saves each choice as asked. */
const settingClient = (optedIn: boolean): Pick<ReceiptReadingClient, "status" | "setConsent"> => ({
  status: async () => ({ enabled: true, optedIn }),
  setConsent: async (enabled) => ({ enabled: true, optedIn: enabled }),
});

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const receiptReadingSettingStates = {
  /** Not turned on yet: the hint says what is sent, and to whom. */
  off: { client: settingClient(false) },
  on: { client: settingClient(true) },
} satisfies Record<string, ReceiptReadingSettingProps>;
