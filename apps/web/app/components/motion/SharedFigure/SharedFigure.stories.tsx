import { Button, Money } from "@repo/ui";
import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { startTransition, useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import { SharedFigure } from "./SharedFigure";

const meta: Meta<typeof SharedFigure> = {
  title: "3. Patterns/Motion/SharedFigure",
  component: SharedFigure,
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof SharedFigure>;

/** The two places one figure shows: small on a Home card, large at the head of its page. */
const Example = () => {
  const [open, setOpen] = useState(false);
  return (
    <div className={css({ display: "grid", gap: "6", justifyItems: "start", minHeight: "160px" })}>
      <Button
        onClick={() => startTransition(() => setOpen((was) => !was))}
        size="sm"
        variant="secondary"
      >
        {open ? "Back to Home" : "Open Savings"}
      </Button>
      <div key={open ? "page" : "card"} className={css({ color: "text.primary" })}>
        <SharedFigure name="savings-total">
          <Money fractionDigits={0} size={open ? "kpi" : "md"} value={17_600} />
        </SharedFigure>
      </div>
    </div>
  );
};

const play: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await userEvent.click(canvas.getByRole("button", { name: "Open Savings" }));
  await expect(await canvas.findByRole("button", { name: "Back to Home" })).toBeInTheDocument();
  await expect(canvasElement.querySelectorAll("[data-shared-figure]")).toHaveLength(1);
};

export const Default: Story = { render: () => <Example />, globals: { theme: "light" }, play };

export const Dark: Story = { ...Default, globals: { theme: "dark" } };
