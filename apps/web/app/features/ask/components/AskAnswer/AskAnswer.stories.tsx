import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { AskAnswer } from "./AskAnswer";

const meta: Meta<typeof AskAnswer> = {
  title: "3. Patterns/Ask/AskAnswer",
  component: AskAnswer,
  parameters: { layout: "padded" },
  args: {
    onAskAnother: fn(),
    blocks: [
      { kind: "heading", pieces: [{ text: "Some ideas for your budget" }] },
      {
        kind: "paragraph",
        pieces: [
          { text: "After everything goes out, " },
          { slot: "left_over", kind: "money", value: 212.6, sent: 210 },
          { text: " is left each month." },
        ],
      },
      {
        kind: "list",
        items: [
          [
            { text: "You could set your own limit for " },
            { slot: "category_1", kind: "label", value: "Lifestyle", sent: "Lifestyle" },
            { text: ", now " },
            { slot: "category_1_monthly", kind: "money", value: 318.4, sent: 320 },
            { text: " a month." },
          ],
          [
            { text: "It may be worth looking at what you pay for " },
            { slot: "line_1", kind: "label", value: "Gym", sent: "Lifestyle 2" },
            { text: " at renewal." },
          ],
        ],
      },
    ],
  },
};
export default meta;
type Story = StoryObj<typeof AskAnswer>;

export const IdeasAnswer: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByText("What was sent, amounts rounded"));
    await expect(canvas.getByText("Budget category 1")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Ask another" }));
    await expect(args.onAskAnother).toHaveBeenCalledTimes(1);
  },
};

export const IdeasAnswerDark: Story = { ...IdeasAnswer, globals: { theme: "dark" } };
