import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import { css } from "../../../styled-system/css";
import { Button } from "../Button/Button";
import { RowList } from "./RowList";

const meta: Meta<typeof RowList> = {
  title: "2. Primitives/RowList",
  component: RowList,
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof RowList>;

const START = ["Current account", "Cash ISA", "Workplace pension"];

const Example = () => {
  const [names, setNames] = useState(START);
  return (
    <div className={css({ display: "grid", gap: "4", maxWidth: "360px" })}>
      <div className={css({ display: "flex", gap: "2" })}>
        <Button onClick={() => setNames([...START, "Holiday fund"])} size="sm" variant="secondary">
          Add
        </Button>
        <Button onClick={() => setNames(START.slice(1))} size="sm" variant="secondary">
          Delete
        </Button>
      </div>
      <RowList aria-label="Accounts" ids={names}>
        {names.map((name) => (
          <li
            className={css({
              py: "3",
              textStyle: "body.md",
              borderBottomWidth: "1px",
              borderBottomStyle: "solid",
              borderBottomColor: "border.subtle",
            })}
            key={name}
          >
            {name}
          </li>
        ))}
      </RowList>
    </div>
  );
};

const play: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await userEvent.click(canvas.getByRole("button", { name: "Add" }));
  await expect(canvas.getByText("Holiday fund")).toBeInTheDocument();
  // The new row fades in: the accessibility check and the picture are of the list at rest.
  await Promise.all(
    canvasElement.getAnimations({ subtree: true }).map((motion) => motion.finished),
  );
};

export const Default: Story = { render: () => <Example />, globals: { theme: "light" }, play };

export const Dark: Story = { ...Default, globals: { theme: "dark" } };
