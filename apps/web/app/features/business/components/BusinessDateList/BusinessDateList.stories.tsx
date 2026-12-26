import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { ACME, TODAY } from "../../business.fixtures";
import { BusinessDateList } from "./BusinessDateList";

const meta: Meta<typeof BusinessDateList> = {
  title: "3. Patterns/Business/BusinessDateList",
  component: BusinessDateList,
  args: { dates: ACME.dates, label: "Dates", today: TODAY, onOpen: fn(), onDone: fn() },
};

export default meta;
type Story = StoryObj<typeof BusinessDateList>;

/** One whose day has passed, one ahead and one that is done. */
export const Default: Story = {};
