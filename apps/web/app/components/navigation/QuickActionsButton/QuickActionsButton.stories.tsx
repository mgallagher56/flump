import { Plus } from "@flump/icons/web";
import { PageActionsProvider, useRegisterPageActions } from "@repo/ui";
import type { PageAction } from "@repo/ui";
import type { Meta, StoryObj } from "@storybook/react";
import type { ReactNode } from "react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { QuickActionsButton } from "./QuickActionsButton";

const onAddDebt = fn();
const DEBT_PAGE: Array<PageAction> = [
  {
    id: "debt-add",
    label: "Add a debt",
    icon: Plus,
    onSelect: onAddDebt,
    quickAction: "addDebt",
  },
];

/** A page that registers its main actions, as `PageHeader` does in the app. */
const Page = ({ actions, children }: { actions: Array<PageAction>; children: ReactNode }) => {
  useRegisterPageActions(actions);
  return <div>{children}</div>;
};

const meta: Meta<typeof QuickActionsButton> = {
  title: "3. Patterns/Navigation/QuickActionsButton",
  component: QuickActionsButton,
  parameters: { layout: "fullscreen" },
  args: {
    user: { id: "1" },
    profile: {
      quickActions: ["addDebt", "addExpense", "checkIn"],
      enabledPages: [],
    },
  },
  decorators: [
    (Story) => (
      <PageActionsProvider>
        <Page actions={DEBT_PAGE}>
          <Story />
        </Page>
      </PageActionsProvider>
    ),
  ],
  globals: { viewport: { value: "mobile1" } },
};
export default meta;
type Story = StoryObj<typeof QuickActionsButton>;

/** Opens the menu: the page's own action, the person's others, and the Settings link. */
const openMenu: Story["play"] = async ({ canvasElement }) => {
  const plus = within(canvasElement).getByRole("button", {
    name: "Quick actions",
  });
  await expect(plus).toHaveAttribute("aria-haspopup", "menu");
  await userEvent.click(plus);
  const body = within(document.body);
  const menu = await body.findByRole("menu", { name: "Quick actions" });
  await expect(plus).toHaveAttribute("aria-expanded", "true");
  await expect(
    within(menu)
      .getAllByRole("menuitem")
      .map((i) => i.textContent),
  ).toEqual([
    "Add a debt",
    "Add a budget expense",
    "Start monthly check-in",
    "Choose quick actions",
  ]);
};

export const Closed: Story = {};

export const ClosedDark: Story = { globals: { theme: "dark" } };

export const Open: Story = { play: openMenu };

export const OpenDark: Story = { globals: { theme: "dark" }, play: openMenu };

/** Escape closes the menu and puts focus back on the plus. */
export const EscapeReturnsFocus: Story = {
  play: async (context) => {
    await openMenu(context);
    await userEvent.keyboard("{Escape}");
    const plus = within(context.canvasElement).getByRole("button", {
      name: "Quick actions",
    });
    await waitFor(() => expect(plus).toHaveFocus());
  },
};
