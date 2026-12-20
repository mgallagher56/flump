import type { AskResponse, AskStatusResponse } from "@flump/api-contract";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import type { AskClient } from "../../askClient";
import { AskSection } from "./AskSection";

const STATUS: AskStatusResponse = {
  enabled: true,
  optedIn: true,
  used: 1,
  limit: 3,
  resetsOn: "2027-01-01",
};

const ANSWER: AskResponse = {
  status: "answer",
  questionId: "budget-improve",
  saved: false,
  remaining: 1,
  blocks: [
    { kind: "heading", pieces: [{ text: "Where your money goes" }] },
    {
      kind: "paragraph",
      pieces: [
        { text: "Your budget brings in " },
        { slot: "income", kind: "money", value: 2850, sent: 2850 },
        { text: " a month and sends out " },
        { slot: "going_out", kind: "money", value: 2410, sent: 2410 },
        { text: ", leaving " },
        { slot: "left_over", kind: "money", value: 440, sent: 440 },
        { text: "." },
      ],
    },
    {
      kind: "list",
      items: [
        [
          { slot: "category_1", kind: "label", value: "Housing", sent: "Housing" },
          { text: " is the largest category at " },
          { slot: "category_1_monthly", kind: "money", value: 1150, sent: 1150 },
          { text: "." },
        ],
        [
          { text: "Essentials are " },
          { slot: "essentials", kind: "money", value: 1780, sent: 1780 },
          { text: " of that." },
        ],
      ],
    },
  ],
};

/** A client that answers from the story, never the network. */
const clientFor = (
  answer: AskResponse | "pending",
  status: Partial<AskStatusResponse> = {},
): AskClient => ({
  status: async () => ({ ...STATUS, ...status }),
  ask: () =>
    answer === "pending" ? Promise.withResolvers<AskResponse>().promise : Promise.resolve(answer),
  setConsent: async (enabled) => ({ ...STATUS, ...status, optedIn: enabled }),
});

const meta: Meta<typeof AskSection> = {
  title: "3. Patterns/Ask/AskSection",
  component: AskSection,
  parameters: { layout: "padded" },
  args: { page: "budget", client: clientFor(ANSWER) },
  decorators: [
    (Story) => (
      <RolloutFeaturesContext.Provider value={["ask", "budget", "plus"]}>
        <Story />
      </RolloutFeaturesContext.Provider>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof AskSection>;

const pressQuestion = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  await userEvent.click(
    await canvas.findByRole("button", { name: "How can I improve my budget?" }),
  );
  return canvas;
};

export const Questions: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByTestId("ask-allowance")).toHaveTextContent(
      "Written by AI from your figures. 2 of 3 left this month.",
    );
  },
};

export const QuestionsDark: Story = { ...Questions, globals: { theme: "dark" } };

export const Consent: Story = {
  args: { client: clientFor(ANSWER, { optedIn: false }) },
  play: async ({ canvasElement }) => {
    const canvas = await pressQuestion(canvasElement);
    await expect(canvas.getByRole("button", { name: "Turn on AI answers" })).toBeVisible();
  },
};

export const ConsentDark: Story = { ...Consent, globals: { theme: "dark" } };

export const Writing: Story = {
  args: { client: clientFor("pending") },
  play: async ({ canvasElement }) => {
    const canvas = await pressQuestion(canvasElement);
    await expect(canvas.getByTestId("ask-writing")).toHaveTextContent("Writing your answer");
  },
};

export const Answer: Story = {
  play: async ({ canvasElement }) => {
    const canvas = await pressQuestion(canvasElement);
    await expect(await canvas.findByTestId("ask-answer")).toHaveTextContent("£2,850");
  },
};

export const AnswerDark: Story = { ...Answer, globals: { theme: "dark" } };

export const Missing: Story = {
  args: {
    client: clientFor({
      status: "missing",
      questionId: "budget-improve",
      missing: ["budgetIncome"],
      notice: null,
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = await pressQuestion(canvasElement);
    await expect(await canvas.findByTestId("ask-missing")).toHaveTextContent("Add your income");
  },
};

export const Limit: Story = {
  args: {
    client: clientFor({
      status: "limit_reached",
      questionId: "budget-improve",
      resetsOn: "2027-01-01",
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = await pressQuestion(canvasElement);
    await expect(await canvas.findByTestId("ask-limit")).toHaveTextContent("1 January");
  },
};

export const Fallback: Story = {
  args: {
    client: clientFor({ status: "fallback", questionId: "budget-improve", reason: "busy" }),
  },
  play: async ({ canvasElement }) => {
    const canvas = await pressQuestion(canvasElement);
    await expect(await canvas.findByTestId("ask-fallback")).toHaveTextContent(
      "We could not write an answer just now. Nothing was used. Try again in a few minutes.",
    );
  },
};
