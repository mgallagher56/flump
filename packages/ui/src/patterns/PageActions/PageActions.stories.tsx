import { CreditCard, ListPlus, Pencil, Plus } from "@flump/icons/web";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "@storybook/test";
import { css } from "../../../styled-system/css";
import { Button } from "../../primitives/Button/Button";
import { Icon } from "../../primitives/Icon/Icon";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { PageActions } from "./PageActions";
import type { PageAction } from "./PageActions";

const onAdd = fn();
const onCheckIn = fn();

const ACCOUNTS: Array<PageAction> = [
  {
    id: "story-check-in",
    label: "Start monthly check-in",
    variant: "outline",
    href: "?checkIn=1",
    onSelect: onCheckIn,
  },
  { id: "story-add-account", label: "Add account", icon: Plus, href: "?add=1", onSelect: onAdd },
];

const meta: Meta<typeof PageActions> = {
  title: "3. Patterns/PageActions",
  component: PageActions,
  parameters: { layout: "padded" },
  args: { actions: ACCOUNTS, placement: "section" },
};

export default meta;
type Story = StoryObj<typeof PageActions>;

/** The section spot (from md): the companion, then the main action, in reading order. */
const play: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const add = canvas.getByRole("link", { name: "Add account" });
  const checkIn = canvas.getByRole("link", { name: "Start monthly check-in" });
  await expect(add).toHaveAttribute("data-variant", "primary");
  await expect(checkIn).toHaveAttribute("data-variant", "outline");
  // A click runs the action in place instead of following the link.
  await userEvent.click(add);
  await expect(onAdd).toHaveBeenCalled();
  await expect(window.location.search).not.toContain("add=1");
};

export const Default: Story = { globals: { theme: "light" }, play };

export const Dark: Story = { globals: { theme: "dark" }, play };

const stack = css({ display: "flex", flexDirection: "column", gap: "page.section" });

/** On section headings, as the pages use it: alone, and before a quiet "Edit budget". */
const OnSectionHeadings = () => (
  <div className={stack}>
    <SectionHeader
      description="Select edit on a debt to see or change its rate and minimum payment."
      domain="debt"
      icon={CreditCard}
      pageActions={[{ id: "story-add-debt", label: "Add a debt", icon: Plus, onSelect: onAdd }]}
      title="Your debts"
    />
    <SectionHeader
      action={
        <Button size="sm" variant="outline">
          <Icon icon={Pencil} size="sm" stamp="small" />
          Edit budget
        </Button>
      }
      description="Your regular monthly spending, by category."
      domain="budget"
      icon={CreditCard}
      pageActions={[
        {
          id: "story-add-common",
          label: "Add common budget items",
          icon: ListPlus,
          onSelect: onAdd,
        },
      ]}
      title="Where your money goes"
    />
  </div>
);

const headingsPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const add = canvas.getByRole("button", { name: "Add common budget items" });
  const edit = canvas.getByRole("button", { name: "Edit budget" });
  // The main action comes first, so focus meets it before "Edit budget".
  await expect(add.compareDocumentPosition(edit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  await expect(canvas.getByRole("button", { name: "Add a debt" })).toBeVisible();
};

export const SectionHeadings: Story = {
  globals: { theme: "light" },
  render: () => <OnSectionHeadings />,
  play: headingsPlay,
};

export const SectionHeadingsDark: Story = {
  globals: { theme: "dark" },
  render: () => <OnSectionHeadings />,
  play: headingsPlay,
};

/** A narrow column (as at 320px or 200% text): the buttons drop under the heading text. */
const narrowPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const heading = canvas.getByRole("heading", { name: "Where your money goes" });
  const add = canvas.getByRole("button", { name: "Add common budget items" });
  await expect(add.getBoundingClientRect().top).toBeGreaterThanOrEqual(
    heading.getBoundingClientRect().bottom,
  );
  // Nothing sticks out of the column.
  await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
};

const narrow = css({ maxWidth: "18rem" });

export const NarrowWraps: Story = {
  globals: { theme: "light" },
  render: () => (
    <div className={narrow}>
      <OnSectionHeadings />
    </div>
  ),
  play: narrowPlay,
};
