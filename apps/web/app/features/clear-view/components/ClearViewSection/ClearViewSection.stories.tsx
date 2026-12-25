import type { Meta, StoryObj } from "@storybook/react";
import { ClearViewLines, ClearViewSection } from "./ClearViewSection";

const meta: Meta<typeof ClearViewSection> = {
  title: "6. Pages/Home/ClearViewSection",
  component: ClearViewSection,
  args: {
    title: "What you own",
    children: (headingId) => (
      <ClearViewLines
        labelledBy={headingId}
        lines={[
          { id: "a", name: "Current account", amount: "£3,400" },
          { id: "b", name: "Savings", note: "Your 50% share", amount: "£7,600" },
        ]}
        total={{ id: "total", name: "Total", amount: "£11,000" }}
      />
    ),
  },
};

export default meta;

export const WithTotal: StoryObj<typeof ClearViewSection> = {};
