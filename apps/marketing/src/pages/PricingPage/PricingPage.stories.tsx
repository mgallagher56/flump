import type { Meta, StoryObj } from "@storybook/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router";
import { expect, within } from "storybook/test";
import { StillMotionProvider } from "../../context/StillMotionContext";
import { PricingPage } from "./PricingPage";

const meta: Meta<typeof PricingPage> = {
  title: "6. Pages/Marketing/PricingPage",
  tags: ["visual"],
  component: PricingPage,
  decorators: [
    // The rest state, as with reduced motion: axe checks what a reader sees once a moment ends.
    (Story) => (
      <StillMotionProvider>
        <Story />
      </StillMotionProvider>
    ),
    (Story) => (
      <HelmetProvider>
        <MemoryRouter>
          <Story />
        </MemoryRouter>
      </HelmetProvider>
    ),
  ],
  parameters: { layout: "fullscreen" },
};

export default meta;
type Story = StoryObj<typeof PricingPage>;

const assertPricing: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByRole("heading", { level: 1, name: "Pricing" })).toBeInTheDocument();
  const free = canvasElement.querySelector<HTMLElement>('[data-plan="free"]');
  // The footer has its own "Flump" heading, so look inside the free plan's card.
  await expect(within(free ?? canvasElement).getByRole("heading", { name: "Flump" })).toBeVisible();
  await expect(within(free ?? canvasElement).getByText("Free")).toBeVisible();
  await expect(canvas.queryByText("Flump Plus")).toBeNull();
  await expect(canvas.queryByRole("switch")).toBeNull();
  await expect(canvas.queryByText(/£4\.99/)).toBeNull();
};

const assertPlusOpen: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const free = canvasElement.querySelector<HTMLElement>('[data-plan="free"]');
  await expect(free).not.toBeNull();
  // The footer has its own "Flump" heading, so look inside the free plan's card.
  await expect(within(free ?? canvasElement).getByRole("heading", { name: "Flump" })).toBeVisible();
  await expect(canvas.getByRole("heading", { name: "Flump Plus" })).toBeVisible();
  // Each amount and how often it is paid are separate elements in one definition.
  const prices = canvas.getAllByRole("definition");
  await expect(prices.map((price) => price.textContent)).toEqual([
    "£4.99 a month",
    "£44.99 a year",
  ]);
  for (const price of prices) {
    await expect(price).toBeVisible();
  }
};

export const Light: Story = { globals: { theme: "light" }, play: assertPricing };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertPricing,
};

/** Every area Flump Plus adds to is on, so its list is at its longest. */
const withPlusAreas: NonNullable<Story["beforeEach"]> = () => {
  Object.assign(globalThis, {
    __FLUMP_OPEN_AREAS__: ["homeCharts", "plans", "goalsInOrder", "yearPlan"],
  });
  return () => {
    Object.assign(globalThis, { __FLUMP_OPEN_AREAS__: null });
  };
};

/** Once Flump Plus is open to everyone: the free plan, then Plus with its prices. */
export const PlusOpenLight: Story = {
  beforeEach: withPlusAreas,
  args: { plusOpen: true, connectAiOpen: true },
  globals: { theme: "light" },
  play: assertPlusOpen,
};

export const PlusOpenDark: Story = {
  beforeEach: withPlusAreas,
  args: { plusOpen: true, connectAiOpen: true },
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertPlusOpen,
};
