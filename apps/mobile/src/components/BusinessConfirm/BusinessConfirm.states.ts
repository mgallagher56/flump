import {
  BUSINESS_CLOSE,
  BUSINESS_HAND_OVER,
  closeBusinessTitle,
  handOverTitle,
} from "@flump/copy/businessPeople";
import type { BusinessConfirmProps } from "./BusinessConfirm";

const noop = () => undefined;
const handOver = {
  title: handOverTitle("Priya"),
  description: BUSINESS_HAND_OVER.description,
  confirmLabel: BUSINESS_HAND_OVER.confirm,
  onConfirm: noop,
  onCancel: noop,
  testID: "business-hand-over",
} satisfies BusinessConfirmProps;

export const businessConfirmStates = {
  handOver,
  signInAgain: { ...handOver, signInAgain: true },
  refused: { ...handOver, error: "The business was not handed over." },
  close: {
    ...handOver,
    title: closeBusinessTitle("Acme Ltd"),
    description: BUSINESS_CLOSE.description,
    confirmLabel: BUSINESS_CLOSE.confirm,
    phrase: BUSINESS_CLOSE.phrase,
    testID: "business-close",
  },
} satisfies Record<string, BusinessConfirmProps>;
