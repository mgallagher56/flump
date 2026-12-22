import { SegmentedControl } from "@repo/ui";
import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { startTransition, useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import { PageTransition } from "./PageTransition";

const meta: Meta<typeof PageTransition> = {
  title: "3. Patterns/Motion/PageTransition",
  component: PageTransition,
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof PageTransition>;

const PAGES = [
  { value: "budget", label: "Budget" },
  { value: "savings", label: "Savings" },
];

/** The choice stays while the page under it fades into the next. */
const Example = () => {
  const [page, setPage] = useState("budget");
  return (
    <div className={css({ display: "grid", gap: "6", justifyItems: "start" })}>
      <SegmentedControl
        legend="Page"
        onValueChange={(next) => startTransition(() => setPage(next))}
        options={PAGES}
        value={page}
      />
      <PageTransition page={page}>
        <h2 className={css({ textStyle: "heading.md", color: "text.primary" })}>
          {page === "budget" ? "Your budget" : "Your savings"}
        </h2>
      </PageTransition>
    </div>
  );
};

const play: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await userEvent.click(canvas.getByRole("radio", { name: "Savings" }));
  await expect(await canvas.findByRole("heading", { name: "Your savings" })).toBeInTheDocument();
};

export const Default: Story = { render: () => <Example />, globals: { theme: "light" }, play };

export const Dark: Story = { ...Default, globals: { theme: "dark" } };
