import { Button } from "@repo/ui";
import type { Meta, StoryObj } from "@storybook/react";
import { createRoutesStub } from "react-router";
import { LeaveExample } from "./LeaveExample";

const meta: Meta<typeof LeaveExample> = {
  title: "3. Patterns/Example/LeaveExample",
  component: LeaveExample,
  args: { children: <Button type="submit">Leave the example</Button> },
  decorators: [
    (Story) => {
      const Stub = createRoutesStub([{ path: "/", Component: Story }]);
      return <Stub initialEntries={["/"]} />;
    },
  ],
};

export default meta;
type Story = StoryObj<typeof LeaveExample>;

export const Default: Story = {};
