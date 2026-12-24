import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { PaidFromNote } from "./PaidFromNote";

const saved = { kind: "salary", createdAt: "2026-12-10T09:00:00.000Z" } as const;
const NOW = {
  ...saved,
  id: "now",
  amount: 45_000,
  startMonth: "2026-12",
  current: true,
  updatedAt: saved.createdAt,
};

const meta: Meta<typeof PaidFromNote> = {
  title: "3. Patterns/Settings/PaidFromNote",
  component: PaidFromNote,
  tags: ["visual"],
  parameters: { layout: "padded" },
  args: {
    entries: [{ ...NOW, id: "then", amount: 41_000, startMonth: "2024-04", current: false }, NOW],
    added: true,
    thisMonth: "2026-12",
    onMovedOn: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof PaidFromNote>;

export const AfterAChange: Story = {};
export const FirstPay: Story = { args: { entries: [NOW] } };
