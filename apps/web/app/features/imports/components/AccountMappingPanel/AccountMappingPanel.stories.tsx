import { initialAccountMap } from "@flump/finance-engine/imports";
import type { AccountMap } from "@flump/finance-engine/imports";
import { EXISTING_ACCOUNTS, PREVIEW_ACCOUNTS } from "@flump/finance-engine/imports-fixtures";
import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import { AccountMappingPanel } from "./AccountMappingPanel";

const Stateful = () => {
  const [map, setMap] = useState<AccountMap>(initialAccountMap(PREVIEW_ACCOUNTS));
  return (
    <AccountMappingPanel
      accounts={PREVIEW_ACCOUNTS}
      existing={EXISTING_ACCOUNTS}
      map={map}
      onChange={(ref, id) => setMap((m) => ({ ...m, [ref]: id }))}
    />
  );
};

const meta: Meta<typeof Stateful> = {
  title: "3. Patterns/Imports/AccountMappingPanel",
  component: Stateful,
};

export default meta;
type Story = StoryObj<typeof Stateful>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const isa = canvas.getByLabelText("Stocks ISA") as HTMLSelectElement;
    await userEvent.selectOptions(isa, EXISTING_ACCOUNTS[0]?.id);
    await expect(isa.value).toBe(EXISTING_ACCOUNTS[0]?.id);
  },
};

export const NewWithDetails: Story = {
  render: () => (
    <AccountMappingPanel
      accounts={PREVIEW_ACCOUNTS.map((account) => ({
        ...account,
        details: { interestRate: 4.5, monthlyContribution: 250 },
      }))}
      existing={EXISTING_ACCOUNTS}
      map={Object.fromEntries(PREVIEW_ACCOUNTS.map((account) => [account.ref, null]))}
      onChange={() => {}}
    />
  ),
};
