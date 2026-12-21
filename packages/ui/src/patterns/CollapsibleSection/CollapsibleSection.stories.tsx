import { LifeBuoy, WalletCards } from "@flump/icons/web";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "@storybook/test";
import { css } from "../../../styled-system/css";
import { Card } from "../../primitives/Card/Card";
import { Money } from "../../primitives/Money/Money";
import { PageSection } from "../PageSection/PageSection";
import { ResultBlock } from "../ResultBlock/ResultBlock";
import { CollapsibleSection } from "./CollapsibleSection";

const meta: Meta<typeof CollapsibleSection> = {
  title: "3. Patterns/CollapsibleSection",
  component: CollapsibleSection,
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof CollapsibleSection>;

const page = css({
  display: "flex",
  flexDirection: "column",
  gap: "page.section",
  maxWidth: "44rem",
});
const body = css({
  margin: "0",
  textStyle: "body.md",
  color: "text.secondary",
});
const narrow = css({ maxWidth: "24rem" });

/** A supplementary section closed to its header: the title is the button, the summary shows. */
const CollapsibleSections = () => (
  <div className={page}>
    <PageSection
      description="Your income and what you spend each month."
      domain="pay"
      icon={WalletCards}
      id="money-goes"
      title="Where your money goes"
    >
      <Card>
        <p className={body}>Housing, bills, living costs and extras.</p>
      </Card>
    </PageSection>
    <CollapsibleSection
      description="How long your savings would cover the essentials."
      icon={LifeBuoy}
      id="money-lasts"
      summary="About 1.5 months"
      title="How long your money lasts"
      tone="accent"
    >
      <ResultBlock
        className={narrow}
        figure="1.5 months"
        label="Breathing room"
        leadIn="About"
        row={{
          label: "Money to draw on",
          value: <Money size="sm" value={4200} />,
        }}
      />
    </CollapsibleSection>
  </div>
);

export const Default: Story = {
  globals: { theme: "light" },
  render: () => <CollapsibleSections />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const toggle = canvas.getByRole("button", {
      name: /^How long your money lasts/,
    });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(canvas.getByText("About 1.5 months")).toBeVisible();
    await expect(canvas.queryByText("Money to draw on")).not.toBeVisible();
  },
};

export const Dark: Story = { ...Default, globals: { theme: "dark" } };

/** The same section opened: the description returns and the chevron turns. */
export const Open: Story = {
  globals: { theme: "light" },
  render: () => <CollapsibleSections />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const toggle = canvas.getByRole("button", {
      name: /^How long your money lasts/,
    });
    await userEvent.click(toggle);
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    // The content fades in after a press, so it is visible once the fade ends.
    await waitFor(() => expect(canvas.getByText("Money to draw on")).toBeVisible());
  },
};

export const Phone: Story = {
  ...Default,
  globals: { ...Default.globals, viewport: { value: "mobile1" } },
};
