import type { Meta, StoryObj } from "@storybook/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router";
import { expect, within } from "storybook/test";
import { StillMotionProvider } from "../../context/StillMotionContext";
import { HelpPage } from "./HelpPage";

const meta: Meta<typeof HelpPage> = {
  title: "6. Pages/Marketing/HelpPage",
  component: HelpPage,
  decorators: [
    (Story) => {
      Object.assign(globalThis, {
        __FLUMP_OPEN_AREAS__: [
          "helpCentre",
          "accountsList",
          "checkIn",
          "budget",
          "pay",
          "selfAssessment",
        ],
      });
      return <Story />;
    },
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
  beforeEach: () => () => {
    Object.assign(globalThis, { __FLUMP_OPEN_AREAS__: null });
  },
};

export default meta;
type Story = StoryObj<typeof HelpPage>;

const assertPage: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByRole("heading", { level: 1, name: "How can we help?" })).toBeVisible();
};

export const Light: Story = { globals: { theme: "light" }, play: assertPage };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertPage,
};
