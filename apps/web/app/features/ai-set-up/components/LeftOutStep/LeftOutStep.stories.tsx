import { AI_SET_UP } from "@flump/copy/aiSetUp";
import { NO_LEFT_OUT_VALUES } from "@flump/finance-engine/onboarding";
import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { expect, fn, userEvent, within } from "storybook/test";
import { SAVED_IMPORT } from "../../testing";
import { LeftOutStep } from "./LeftOutStep";

const meta: Meta<typeof LeftOutStep> = {
  title: "6. Pages/AI set-up/LeftOutStep",
  tags: ["visual"],
  component: LeftOutStep,
  parameters: { layout: "fullscreen" },
  render: function Typing(args) {
    const [typed, setTyped] = useState(args.typed);
    return <LeftOutStep {...args} onType={setTyped} typed={typed} />;
  },
  args: {
    batch: SAVED_IMPORT,
    leftOut: ["salary", "region", "age"],
    ukRules: true,
    isSaving: false,
    error: null,
    typed: NO_LEFT_OUT_VALUES,
    onType: fn(),
    onFinish: fn(),
    progress: { step: 4, of: 4 },
    exit: { label: AI_SET_UP.saveAndExit, onExit: fn(), isSaving: false, error: null },
  },
};
export default meta;
type Story = StoryObj<typeof LeftOutStep>;

export const LeftOut: Story = {
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByLabelText("Yearly salary before tax"), "32000");
    await userEvent.click(canvas.getByRole("radio", { name: "England" }));
    await userEvent.type(canvas.getByLabelText("Your age"), "34");
    await userEvent.click(canvas.getByRole("button", { name: AI_SET_UP.finish.finish }));
    await expect(args.onFinish).toHaveBeenCalledWith({
      age: 34,
      grossSalary: 32_000,
      monthlyTakeHome: null,
      taxRegion: "ENGLAND",
    });
  },
};

export const LeftOutDark: Story = { tags: ["!visual"], globals: { theme: "dark" } };

export const NothingLeft: Story = { args: { leftOut: [] } };

export const SaveFailed: Story = { args: { error: AI_SET_UP.finish.failed } };
