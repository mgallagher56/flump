import type { Meta, StoryObj } from "@storybook/react";
import { FinishSetupRow } from "./FinishSetupRow";

const meta: Meta<typeof FinishSetupRow> = {
  title: "Dashboard/FinishSetupRow",
  component: FinishSetupRow,
  args: { to: "/app/onboarding" },
};
export default meta;

export const Default: StoryObj<typeof FinishSetupRow> = {};
