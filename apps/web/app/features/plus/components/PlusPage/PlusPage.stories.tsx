import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import type { RolloutFeatures } from "~/utils/rollout";
import { PlusPage } from "./PlusPage";

type Story = StoryObj<typeof PlusPage>;

const TICK = "I have read the key terms. I want Flump Plus to start today and to pay now.";

/** The switches that are on. The charts and plans are drawn in the first stories only. */
const withFeatures = (features: RolloutFeatures): NonNullable<Story["decorators"]> => [
  (Story) => (
    <RolloutFeaturesContext.Provider value={features}>
      <Story />
    </RolloutFeaturesContext.Provider>
  ),
];
const OPEN = ["plus", "connectAi", "workLog", "selfAssessment"] as const;
const EVERYTHING = [...OPEN, "homeCharts", "plans", "goalsInOrder", "yearPlan"] as const;

const meta: Meta<typeof PlusPage> = {
  title: "6. Pages/Plus/PlusPage",
  tags: ["visual"],
  component: PlusPage,
  parameters: { layout: "fullscreen" },
  args: {
    entitlements: { plus: false, until: null, source: null, shared: false },
    onCheckout: fn(),
  },
};

export default meta;

/** Every part open, with the example household's charts drawn. */
export const Options: Story = {
  decorators: withFeatures(EVERYTHING),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const charts = await canvas.findAllByRole("button", { name: /Show data/ }, { timeout: 10_000 });
    await expect(charts).toHaveLength(4);
    await expect(canvas.getByRole("heading", { level: 1, name: "Flump Plus" })).toBeDefined();
    await expect(canvas.getByRole("button", { name: "Continue to payment" })).toBeDisabled();
  },
};

export const OptionsDark: Story = { ...Options, globals: { theme: "dark" } };

/** Somebody self-employed: the part for them comes first. */
export const WorksForSelf: Story = {
  decorators: withFeatures(OPEN),
  args: { worksForSelf: true },
  play: async ({ canvasElement }) => {
    const [first] = within(canvasElement).getAllByRole("heading", { level: 2 });
    await expect(first).toHaveTextContent("If you work for yourself");
  },
};

/** Only the limits on invoices and receipts, before the other parts open. */
export const FewParts: Story = {
  decorators: withFeatures(["plus", "workLog", "selfAssessment"]),
};

/** Monthly chosen and ticked: the key terms sit right above the open button. */
export const MonthlyTicked: Story = {
  decorators: withFeatures(OPEN),
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("radio", { name: /Monthly/ }));
    const button = canvas.getByRole("button", { name: "Continue to payment" });
    await expect(button).toBeDisabled();
    await userEvent.click(canvas.getByRole("checkbox", { name: TICK }));
    await expect(button).toBeEnabled();
    await userEvent.click(button);
    await expect(args.onCheckout).toHaveBeenCalledWith("monthly", 1);
  },
};

export const MonthlyTickedDark: Story = { ...MonthlyTicked, globals: { theme: "dark" } };

export const AlreadyPlus: Story = {
  decorators: withFeatures(OPEN),
  args: { outcome: "already_plus" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("radio", { name: /Annual/ }));
    await expect(canvas.getByTestId("plus-already")).toHaveTextContent(
      "You already have Flump Plus.",
    );
  },
};

export const PaymentNotConfirmed: Story = {
  decorators: withFeatures(OPEN),
  args: { outcome: "plus_confirming" },
};

export const HasPlus: Story = {
  decorators: withFeatures(OPEN),
  args: { entitlements: { plus: true, until: null, source: "stripe", shared: false } },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("heading", { name: "You have Flump Plus" }),
    ).toBeDefined();
  },
};

export const HasPlusDark: Story = { ...HasPlus, globals: { theme: "dark" } };

/** The plan for two, while it is on sale. */
const onSale = withFeatures([...OPEN, "plusForTwo"]);

export const ForTwo: Story = {
  decorators: onSale,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("radio", { name: /You and one other person/ }));
    await userEvent.click(canvas.getByRole("radio", { name: /Annual/ }));
    await expect(canvas.getByTestId("plus-key-terms")).toHaveTextContent("£64.99 a year");
  },
};

export const ForTwoDark: Story = { ...ForTwo, globals: { theme: "dark" } };

export const MoveToTwo: Story = {
  decorators: onSale,
  args: {
    canMoveTo: ["monthly", "annual"],
    entitlements: {
      plus: true,
      until: "2027-01-16T12:00:00.000Z",
      source: "stripe",
      shared: false,
    },
    onMoveToTwo: fn(),
  },
};

export const PaidByOther: Story = {
  decorators: onSale,
  args: { entitlements: { plus: true, until: null, source: null, shared: true } },
};
