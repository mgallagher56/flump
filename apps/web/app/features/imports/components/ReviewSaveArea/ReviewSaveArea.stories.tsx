import { Button, Heading } from "@repo/ui";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { ReviewSaveArea } from "./ReviewSaveArea";

const meta: Meta<typeof ReviewSaveArea> = {
  title: "3. Patterns/Imports/ReviewSaveArea",
  component: ReviewSaveArea,
  args: {
    summary: "3 new balances, 1 replaced, 1 unchanged.",
    action: <Button type="button">Save 4 monthly balances</Button>,
  },
};

export default meta;
type Story = StoryObj<typeof ReviewSaveArea>;

export const Default: Story = {
  args: {
    children: (
      <>
        <Heading as="h2" size="sm">
          Review changes
        </Heading>
        <p>Easy access saver, October 2026</p>
      </>
    ),
  },
};

/** The rows start just above the foot of the screen: the bar waits below their heading. */
export const HeadingAtTheFoot: Story = {
  args: {
    children: (
      <>
        <Heading as="h2" size="sm">
          Review changes
        </Heading>
        <div style={{ height: "150vh" }}>Many rows</div>
      </>
    ),
  },
  decorators: [
    (Story) => (
      <>
        <div style={{ height: "calc(100vh - 90px)" }} />
        <Story />
      </>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const heading = canvas.getByRole("heading", { name: "Review changes" });
    const bar = canvas.getByTestId("import-save-bar");
    const view = canvasElement.ownerDocument.defaultView;
    view?.scrollTo(0, 0);
    await expect(bar.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      heading.getBoundingClientRect().bottom,
    );
    // Further down, it is in view over the rows.
    if (view && getComputedStyle(bar).position === "sticky") {
      view.scrollTo(0, 400);
      await expect(bar.getBoundingClientRect().bottom).toBeLessThanOrEqual(view.innerHeight);
      view.scrollTo(0, 0);
    }
  },
};
