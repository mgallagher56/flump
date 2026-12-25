import type { Meta, StoryObj } from "@storybook/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter, Route, Routes } from "react-router";
import { expect, within } from "storybook/test";
import { StillMotionProvider } from "../../context/StillMotionContext";
import { HelpArticlePage } from "./HelpArticlePage";

const meta: Meta<typeof HelpArticlePage> = {
  title: "6. Pages/Marketing/HelpArticlePage",
  component: HelpArticlePage,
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
        <MemoryRouter initialEntries={["/help/add-a-bill"]}>
          <Routes>
            <Route element={<Story />} path="/help/:article" />
          </Routes>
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
type Story = StoryObj<typeof HelpArticlePage>;

const assertPage: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(
    canvas.getByRole("heading", { level: 1, name: "Add a bill or a regular cost" }),
  ).toBeVisible();
};

export const Light: Story = { globals: { theme: "light" }, play: assertPage };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertPage,
};
