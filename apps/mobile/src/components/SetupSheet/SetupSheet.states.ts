import { SETUP_SHEET } from "@flump/copy/onboarding";
import type { SetupSheetProps } from "./SetupSheet";

export const setupSheetStates = {
  income: { title: SETUP_SHEET.income, tile: { name: "briefcase", tone: "rose" }, children: null },
} satisfies Record<string, SetupSheetProps>;
