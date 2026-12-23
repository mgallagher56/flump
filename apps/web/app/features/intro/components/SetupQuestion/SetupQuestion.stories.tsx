import { SETUP_PICK_KEYS } from "@flump/api-contract";
import type { SetupPickKey } from "@flump/api-contract";
import { SETUP_PICK_LABELS, SETUP_QUESTION } from "@flump/copy/onboarding";
import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { expect, fn, userEvent, within } from "storybook/test";
import { SetupQuestion } from "./SetupQuestion";

const meta: Meta<typeof SetupQuestion> = {
  title: "6. Pages/Intro/SetupQuestion",
  component: SetupQuestion,
  args: { labelledBy: "setup-question", offered: SETUP_PICK_KEYS, onChange: fn(), picks: [] },
  render: function Render({ onChange, picks: initial, ...args }) {
    const [picks, setPicks] = useState<ReadonlyArray<SetupPickKey>>(initial);
    return (
      <>
        <h2 id={args.labelledBy}>{SETUP_QUESTION.heading}</h2>
        <SetupQuestion
          {...args}
          onChange={(next) => {
            onChange(next);
            setPicks(next);
          }}
          picks={picks}
        />
      </>
    );
  },
};
export default meta;
type Story = StoryObj<typeof SetupQuestion>;

export const NothingPicked: Story = {
  play: async ({ canvasElement }) => {
    const debt = within(canvasElement).getByRole("checkbox", { name: SETUP_PICK_LABELS.debt });
    await userEvent.click(debt);
    await expect(debt).toBeChecked();
  },
};

export const Saving: Story = { args: { picks: ["debt", "pension"], disabled: true } };
