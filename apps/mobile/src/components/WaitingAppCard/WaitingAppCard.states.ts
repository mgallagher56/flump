import type { WaitingAppCardProps } from "./WaitingAppCard";

const onOpen = () => undefined;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const waitingAppCardStates = {
  one: { apps: [{ clientName: "Claude", status: "pending" }], onOpen },
  unnamed: { apps: [{ clientName: null, status: "pending" }], onOpen },
  many: {
    apps: [
      { clientName: "Claude", status: "pending" },
      { clientName: "Codex", status: "pending" },
      { clientName: "Cursor", status: "approved" },
    ],
    onOpen,
  },
} satisfies Record<string, WaitingAppCardProps>;
