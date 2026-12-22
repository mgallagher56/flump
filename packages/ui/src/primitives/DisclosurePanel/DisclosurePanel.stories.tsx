import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "@storybook/test";
import { useState } from "react";
import type { FC } from "react";
import { css } from "../../../styled-system/css";
import { Button } from "../Button/Button";
import { DisclosurePanel } from "./DisclosurePanel";
import type { DisclosurePanelProps } from "./DisclosurePanel";

const column = css({
  display: "flex",
  flexDirection: "column",
  alignItems: "flex-start",
  gap: "4",
  width: "min(420px, 92vw)",
  color: "text.primary",
  textStyle: "body.md",
});

const Example: FC<Partial<DisclosurePanelProps> & { startOpen?: boolean }> = ({
  startOpen = false,
  ...rest
}) => {
  const [open, setOpen] = useState(startOpen);
  return (
    <div className={column}>
      <Button
        aria-controls="costs"
        aria-expanded={open}
        size="sm"
        variant="outline"
        onClick={() => setOpen(!open)}
      >
        Buying costs
      </Button>
      <DisclosurePanel {...rest} gap="4" id="costs" open={open}>
        Solicitor, survey and moving costs are not part of the loan, so set them aside separately.
      </DisclosurePanel>
      <p>The line below moves down as the panel opens.</p>
    </div>
  );
};

const meta: Meta<typeof Example> = {
  title: "2. Primitives/DisclosurePanel",
  component: Example,
  parameters: { layout: "centered" },
};

export default meta;

type Story = StoryObj<typeof Example>;

export const Closed: Story = {};

/** Open on arrival: drawn still. */
export const Open: Story = { args: { startOpen: true } };

/** Closed content stays mounted, so what was typed inside survives. */
export const KeepsItsContent: Story = {
  args: { keepMounted: true },
  tags: ["!autodocs"],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const button = canvas.getByRole("button", { name: "Buying costs" });
    const text = canvas.getByText(/Solicitor/);
    await expect(text).not.toBeVisible();
    await userEvent.click(button);
    await waitFor(() => expect(text).toBeVisible());
    await userEvent.click(button);
    await waitFor(() => expect(text).not.toBeVisible());
  },
};
