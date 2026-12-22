import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "@storybook/test";
import { useState } from "react";
import { css } from "../../../styled-system/css";
import { SegmentedControl } from "../SegmentedControl/SegmentedControl";
import { ChangingFigure } from "./ChangingFigure";

const meta: Meta<typeof ChangingFigure> = {
  title: "2. Primitives/ChangingFigure",
  component: ChangingFigure,
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof ChangingFigure>;

const RESULTS: Record<string, string> = { "5": "£41,400", "10": "£72,900", "20": "£158,000" };

const Example = () => {
  const [years, setYears] = useState("5");
  return (
    <div className={css({ display: "grid", gap: "4" })}>
      <SegmentedControl
        legend="Years ahead"
        onValueChange={setYears}
        options={Object.keys(RESULTS).map((value) => ({ value, label: `${value} years` }))}
        value={years}
      />
      <p className={css({ textStyle: "numeric.result", margin: "0" })}>
        <ChangingFigure>{RESULTS[years]}</ChangingFigure>
      </p>
    </div>
  );
};

const play: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await userEvent.click(canvas.getByRole("radio", { name: "10 years" }));
  await expect(canvas.getByText("£72,900")).toBeInTheDocument();
  await expect(canvas.queryByText("£41,400")).toBeNull();
};

export const Default: Story = {
  render: () => <Example />,
  globals: { theme: "light" },
  play,
};

export const Dark: Story = { ...Default, globals: { theme: "dark" } };
