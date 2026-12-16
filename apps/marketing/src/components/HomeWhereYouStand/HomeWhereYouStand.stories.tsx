import type { Meta, StoryObj } from "@storybook/react";
import { MemoryRouter } from "react-router-dom";
import { expect, fireEvent, waitFor, within } from "storybook/test";
import { StillMotionProvider } from "../../context/StillMotionContext";
import { HomeWhereYouStand } from "./HomeWhereYouStand";

const meta: Meta<typeof HomeWhereYouStand> = {
  title: "3. Patterns/Marketing/HomeWhereYouStand",
  component: HomeWhereYouStand,
  parameters: { layout: "padded" },
  // Both parts, the fields then the figures, as the first two steps of "Start in minutes" hold them.
  args: {
    children: ({ fields, figures }) => (
      <>
        {fields}
        {figures}
      </>
    ),
  },
  decorators: [
    // The rest state, as with reduced motion. The glide on input (useGlide) still plays.
    (Story) => (
      <StillMotionProvider>
        <Story />
      </StillMotionProvider>
    ),
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof HomeWhereYouStand>;

/** The example figures, then a new cash total: net worth and breathing room follow it. */
const assertTyping: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByTestId("where-net-worth")).toHaveTextContent("£14,000");
  await expect(canvas.getByTestId("where-breathing-room")).toHaveTextContent("About 3 months");
  const cash = canvas.getByTestId("where-input-cash");
  await fireEvent.change(cash, { target: { value: "9500" } });
  await fireEvent.blur(cash);
  await expect(canvas.getByTestId("where-breathing-room")).toHaveTextContent("About 5 months");
  // The glide is durations.marketing.glide (588 ms), but a busy test browser may throttle frames.
  await waitFor(
    () =>
      expect(
        canvas.getByTestId("where-net-worth").querySelector('[aria-hidden="true"]'),
      ).toHaveTextContent("£17,500"),
    { timeout: 5000 },
  );
};

export const Light: Story = { globals: { theme: "light" }, play: assertTyping };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertTyping,
};
