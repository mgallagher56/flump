import { AI_SET_UP } from "@flump/copy/aiSetUp";
import type { ApproveAppSheetProps } from "./ApproveAppSheet";

const noop = () => undefined;
const shared = {
  visible: false,
  app: "Claude",
  signedInAt: "2026-11-17T09:00:00.000Z",
  several: false,
  approvedBefore: false,
  sharedNames: ["Accounts and net worth", "Budget"],
  sharesDetails: false,
  busy: null,
  error: null,
  onApprove: noop,
  onRefuse: noop,
  onClose: noop,
};

export const approveAppSheetStates = {
  asking: shared,
  oneOfSeveral: { ...shared, several: true, approvedBefore: true, sharesDetails: true },
  approving: { ...shared, busy: "approve" },
  failed: { ...shared, error: AI_SET_UP.approve.failed },
} satisfies Record<string, ApproveAppSheetProps>;
