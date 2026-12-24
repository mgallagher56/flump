import type { Meta, StoryObj } from "@storybook/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router";
import { expect, within } from "storybook/test";
import { StillMotionProvider } from "../../context/StillMotionContext";
import { SelfEmployedPage } from "./SelfEmployedPage";

const meta: Meta<typeof SelfEmployedPage> = {
  title: "6. Pages/Marketing/SelfEmployedPage",
  tags: ["visual"],
  component: SelfEmployedPage,
  decorators: [
    // Runs before the page draws, so each story sets its own switches.
    (Story, { parameters }) => {
      const openAreas: unknown = parameters.openAreas;
      Object.assign(globalThis, { __FLUMP_OPEN_AREAS__: openAreas });
      return <Story />;
    },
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
  parameters: {
    layout: "fullscreen",
    openAreas: ["workLog", "taxPot", "receiptReading", "business"],
  },
  // Leaves the next story with no list read, as it found it.
  beforeEach: () => () => {
    Object.assign(globalThis, { __FLUMP_OPEN_AREAS__: null });
  },
};

export default meta;
type Story = StoryObj<typeof SelfEmployedPage>;

const assertPage: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(
    canvas.getByRole("heading", { level: 1, name: "Working for yourself" }),
  ).toBeVisible();
  await expect(
    canvas.getByRole("list", { name: "From income to what is remaining" }),
  ).toBeVisible();
};

export const Light: Story = { globals: { theme: "light" }, play: assertPage };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertPage,
};

/** Only the work log is open: the first card of each row takes the full width. */
export const WorkLogOnly: Story = {
  parameters: { openAreas: ["workLog"] },
  play: async (context) => {
    await assertPage(context);
    await expect(
      within(context.canvasElement).queryByText("If you run a company"),
    ).not.toBeInTheDocument();
  },
};
