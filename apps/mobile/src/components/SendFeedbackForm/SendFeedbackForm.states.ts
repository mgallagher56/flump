import type { SendFeedbackFormProps } from "./SendFeedbackForm";

const noop = () => undefined;

const base = { onSubmit: noop, onClose: noop } as const;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const sendFeedbackFormStates = {
  empty: { ...base, status: "editing" },
  filled: {
    ...base,
    status: "editing",
    initialKind: "bug",
    initialMessage: "The chart on Home does not load. It shows an empty box.",
  },
  sending: {
    ...base,
    status: "sending",
    initialKind: "idea",
    initialMessage: "A way to name my savings goals.",
  },
  failed: {
    ...base,
    status: "failed",
    initialKind: "problem",
    initialMessage: "The check-in is hard to find.",
  },
  offline: {
    ...base,
    status: "editing",
    offline: true,
    initialKind: "bug",
    initialMessage: "The chart on Home does not load.",
  },
  sent: { ...base, status: "sent" },
} satisfies Record<string, SendFeedbackFormProps>;
