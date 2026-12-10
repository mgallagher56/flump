import type { Meta, StoryObj } from "@storybook/react";
import { useEffect } from "react";
import type { ReactNode } from "react";
import { expect, screen, userEvent, waitFor } from "storybook/test";
import { AccountTypeEnum } from "~/containers/accounts/utils";
import AddEditAccountsDialogBtn from "./AddEditAccountsDialog";

/** Portalled dialogs escape the preview's themed wrapper, so theme the document root too. */
const DarkRoot = ({ children }: { children: ReactNode }) => {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("dark");
    root.setAttribute("data-theme", "dark");
    return () => {
      root.classList.remove("dark");
      root.removeAttribute("data-theme");
    };
  }, []);
  return children;
};

const meta: Meta<typeof AddEditAccountsDialogBtn> = {
  title: "3. Patterns/Dialogs/AddEditAccountsDialog",
  component: AddEditAccountsDialogBtn,
  tags: ["autodocs"],
};

export default meta;
type Story = StoryObj<typeof AddEditAccountsDialogBtn>;

const mockLoaderData = {
  accounts: [
    { id: "acc-1", name: "Main checking account", type: AccountTypeEnum.CURRENT },
    { id: "acc-2", name: "Super Savings", type: AccountTypeEnum.SAVING },
  ],
};

export const AddAccount: Story = {
  args: {
    isEditAccount: false,
    btnSize: "md",
  },
  parameters: {
    router: {
      loaderData: mockLoaderData,
    },
  },
};

export const EditAccount: Story = {
  args: {
    accountId: "acc-2",
    isEditAccount: true,
    btnSize: "md",
  },
  parameters: {
    router: {
      loaderData: mockLoaderData,
    },
  },
};

export const StudentLoanAccount: Story = {
  args: {
    isEditAccount: false,
    btnSize: "md",
  },
  parameters: {
    router: {
      loaderData: mockLoaderData,
    },
  },
  play: async () => {
    await userEvent.click(await screen.findByRole("button", { name: /addAccount|add account/i }));
    const typeSelect = await screen.findByLabelText("Account type");
    expect(screen.queryByLabelText("Repayment plan")).toBeNull();
    await userEvent.selectOptions(typeSelect, AccountTypeEnum.STUDENT_LOAN);
    await waitFor(() => expect(screen.getByLabelText("Repayment plan")).toBeInTheDocument());
  },
};

const liabilityLoaderData = {
  accounts: [
    {
      id: "sl-1",
      name: "Student loan",
      type: AccountTypeEnum.STUDENT_LOAN,
      balance: -38_500,
      studentLoanPlan: "PLAN_2",
    },
  ],
};

const openAdd = async () => {
  await userEvent.click(await screen.findByRole("button", { name: /addAccount|add account/i }));
  await screen.findByRole("dialog");
};

/** Bank connection is deferred: Add account is one manual form with no tab row, flag or not. */
export const OpenAddDialog: Story = {
  args: { isEditAccount: false },
  parameters: { router: { loaderData: { ...mockLoaderData, bankConnectionsEnabled: true } } },
  play: async () => {
    await openAdd();
    await expect(screen.getByLabelText("Name")).toBeInTheDocument();
    await expect(screen.getByLabelText("Account type")).toBeInTheDocument();
    await expect(screen.queryByRole("tablist")).toBeNull();
    await expect(screen.getByRole("group", { name: "About the account" })).toBeInTheDocument();
    await expect(screen.getByRole("group", { name: "What it is worth" })).toBeInTheDocument();
  },
};

export const OpenEditDialog: Story = {
  args: { accountId: "acc-2", isEditAccount: true },
  parameters: { router: { loaderData: mockLoaderData } },
  play: async () => {
    await userEvent.click(await screen.findByRole("button", { name: /edit/i }));
    await screen.findByRole("dialog");
    await expect(screen.getByRole("button", { name: /delete/i })).toHaveAttribute(
      "data-variant",
      "dangerSubtle",
    );
  },
};

/** The 0% interest period end is the shared, themed date picker, with a Clear action. */
export const PromoDatePicker: Story = {
  args: { isEditAccount: false },
  parameters: { router: { loaderData: mockLoaderData } },
  play: async () => {
    await openAdd();
    await userEvent.selectOptions(screen.getByLabelText("Account type"), "Credit Card");
    await userEvent.click(screen.getByRole("button", { name: /^0% interest period ends/ }));
    await userEvent.click(screen.getByRole("button", { name: /^Choose year/ }));
    await userEvent.click(screen.getByRole("button", { name: "2027" }));
    await userEvent.click(screen.getByRole("button", { name: /^Choose month/ }));
    await userEvent.click(screen.getByRole("button", { name: "Jun" }));
    await userEvent.click(screen.getByRole("button", { name: "30 Jun 2027" }));
    await expect(
      screen.getByRole("button", { name: /^0% interest period ends/ }).textContent,
    ).toContain("30 Jun 2027");
  },
};

/** Delete asks in place of the form: one modal, Cancel first, then "Delete {name}". */
export const DeleteConfirm: Story = {
  args: { accountId: "acc-2", isEditAccount: true },
  parameters: { router: { loaderData: mockLoaderData } },
  play: async () => {
    await userEvent.click(await screen.findByRole("button", { name: /edit/i }));
    await screen.findByRole("dialog");
    await userEvent.click(screen.getByRole("button", { name: /delete/i }));
    await expect(screen.getAllByRole("dialog")).toHaveLength(1);
    await expect(screen.queryByRole("alertdialog")).toBeNull();
    await expect(screen.getByText(/This cannot be undone/)).toBeInTheDocument();
    // The same quiet Cancel as the Add and Edit forms.
    await expect(screen.getByRole("button", { name: "Cancel" })).toHaveAttribute(
      "data-variant",
      "ghost",
    );
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await expect(await screen.findByLabelText("Name")).toBeInTheDocument();
  },
};

export const DeleteConfirmDark: Story = {
  ...DeleteConfirm,
  decorators: [
    (Story) => (
      <DarkRoot>
        <Story />
      </DarkRoot>
    ),
  ],
};

/** A liability shows the positive amount owed, labelled "Amount owed". */
export const EditLiability: Story = {
  args: { accountId: "sl-1", isEditAccount: true },
  parameters: { router: { loaderData: liabilityLoaderData } },
  play: async () => {
    await userEvent.click(await screen.findByRole("button", { name: /edit/i }));
    await screen.findByRole("dialog");
    await expect(screen.getByLabelText("Amount owed")).toHaveValue("38,500");
  },
};

export const EditLiabilityDark: Story = {
  ...EditLiability,
  decorators: [
    (Story) => (
      <DarkRoot>
        <Story />
      </DarkRoot>
    ),
  ],
};

const homeLoaderData = {
  accounts: [
    {
      id: "h-1",
      name: "Our house",
      type: AccountTypeEnum.PROPERTY,
      accountSubtype: "home",
      balance: 350_000,
      updatedAt: "2026-12-01T10:00:00.000Z",
    },
    {
      id: "m-1",
      name: "Nationwide",
      type: AccountTypeEnum.MORTGAGE,
      accountSubtype: "residential_mortgage",
      balance: -200_000,
      interestRate: 4.5,
      linkedAccountId: "h-1",
      updatedAt: "2026-12-02T10:00:00.000Z",
    },
  ],
};

/** "Home or property" opens the combined form: the mortgage's fields show with its switch on. */
export const HomeOrProperty: Story = {
  args: { isEditAccount: false },
  parameters: { router: { loaderData: { accounts: [] } } },
  play: async () => {
    await userEvent.click(await screen.findByRole("button", { name: /addAccount|add account/i }));
    await userEvent.selectOptions(
      await screen.findByLabelText("Account type"),
      AccountTypeEnum.PROPERTY,
    );
    await expect(screen.getByRole("group", { name: "About the property" })).toBeInTheDocument();
    await expect(screen.queryByLabelText("Amount owed")).toBeNull();
    await userEvent.click(screen.getByRole("switch", { name: "There is a mortgage on it" }));
    await expect(screen.getByRole("group", { name: "Mortgage" })).toContainElement(
      screen.getByLabelText("Amount owed"),
    );
  },
};

export const HomeOrPropertyDark: Story = {
  ...HomeOrProperty,
  decorators: [
    (Story) => (
      <DarkRoot>
        <Story />
      </DarkRoot>
    ),
  ],
};

/** Editing the mortgage opens the same form as its home: the value and what is owed together. */
export const EditHomePair: Story = {
  args: { accountId: "m-1", isEditAccount: true },
  parameters: { router: { loaderData: homeLoaderData } },
  play: async () => {
    await userEvent.click(await screen.findByRole("button", { name: /edit/i }));
    await screen.findByRole("dialog");
    await expect(screen.getByLabelText("What it is worth (optional)")).toHaveValue("350,000");
    await expect(screen.getByLabelText("Amount owed")).toHaveValue("200,000");
    await expect(screen.getByRole("button", { name: "Delete the mortgage" })).toBeInTheDocument();
  },
};

export const EditHomePairDark: Story = {
  ...EditHomePair,
  decorators: [
    (Story) => (
      <DarkRoot>
        <Story />
      </DarkRoot>
    ),
  ],
};
