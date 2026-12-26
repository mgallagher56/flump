import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { DepthPicture } from "./DepthPicture";

const KINDS = ["tax-years", "retirement", "overpayment", "joint-share"] as const;

const meta: Meta<typeof DepthPicture> = {
  title: "3. Patterns/Marketing/DepthPicture",
  component: DepthPicture,
  parameters: { layout: "padded" },
  args: { kind: "tax-years" },
  render: () => (
    <div className={css({ display: "grid", gap: "8", maxWidth: "560px" })}>
      {KINDS.map((kind) => (
        <DepthPicture key={kind} kind={kind} />
      ))}
    </div>
  ),
};

export default meta;
type Story = StoryObj<typeof DepthPicture>;

const assertAll: Story["play"] = async ({ canvasElement }) => {
  await expect(canvasElement.querySelectorAll("[data-depth-picture]")).toHaveLength(KINDS.length);
  await expect(
    within(canvasElement).getByRole("img", {
      name: "Yearly income: State Pension £12,548, Workplace pension £10,307. Target £26,000",
    }),
  ).toBeVisible();
};

export const Light: Story = { globals: { theme: "light" }, play: assertAll };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertAll,
};
