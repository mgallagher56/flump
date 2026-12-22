import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "@storybook/test";
import { useState } from "react";
import type { ComponentProps, FC } from "react";
import { css } from "../../../styled-system/css";
import { Button } from "../Button/Button";
import { FloatingPanel } from "./FloatingPanel";

const anchor = css({ display: "grid", justifyItems: "start", gap: "2", minHeight: "32" });

const look = css({
  padding: "4",
  borderRadius: "xl",
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "border.subtle",
  backgroundColor: "surface.overlay",
  boxShadow: "overlay",
  color: "text.primary",
  textStyle: "body.sm",
});

const WithButton: FC<ComponentProps<typeof FloatingPanel>> = (args) => {
  const [open, setOpen] = useState(false);
  return (
    <div className={anchor}>
      <Button aria-expanded={open} variant="secondary" onClick={() => setOpen((was) => !was)}>
        Accounts
      </Button>
      <FloatingPanel {...args} open={open} />
    </div>
  );
};

const meta: Meta<typeof FloatingPanel> = {
  title: "2. Primitives/FloatingPanel",
  component: FloatingPanel,
  parameters: { layout: "centered" },
  args: { open: true, origin: "topLeft", className: look, children: "Savings, Pension, Debts" },
};

export default meta;

type Story = StoryObj<typeof FloatingPanel>;

export const Open: Story = {};

/** It grows from its corner, and leaves the page once it has faded back. */
export const OpensAndCloses: Story = {
  render: (args) => <WithButton {...args} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const button = canvas.getByRole("button", { name: "Accounts" });
    await userEvent.click(button);
    const panel = await canvas.findByText("Savings, Pension, Debts");
    await waitFor(() => expect(panel).toBeVisible());
    await userEvent.click(button);
    await waitFor(() => expect(canvas.queryByText("Savings, Pension, Debts")).toBeNull());
  },
};
