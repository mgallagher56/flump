import { homeFormFromPair, newHomeForm } from "@flump/finance-engine";
import type { HomeFormState } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import { HomeFormFields } from "./HomeFormFields";

const Interactive = ({
  initial,
  savedMortgage,
  showsOwnership,
}: {
  initial: HomeFormState;
  savedMortgage: boolean;
  showsOwnership: boolean;
}) => {
  const [state, setState] = useState<HomeFormState>(initial);
  return (
    <HomeFormFields
      state={state}
      onChange={(patch) => setState((current) => ({ ...current, ...patch }))}
      showsOwnership={showsOwnership}
      savedMortgage={savedMortgage}
      savedProperty={savedMortgage}
      onDeleteMortgage={() => undefined}
    />
  );
};

const meta: Meta<typeof Interactive> = {
  title: "3. Patterns/Accounts/HomeFormFields",
  component: Interactive,
  parameters: { layout: "padded" },
  args: { initial: newHomeForm(), savedMortgage: false, showsOwnership: false },
};

export default meta;
type Story = StoryObj<typeof Interactive>;

/** A new home: the mortgage's fields show once the switch is on. */
export const NewHome: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByLabelText("Amount owed")).toBeNull();
    await userEvent.click(canvas.getByRole("switch", { name: "There is a mortgage on it" }));
    await expect(canvas.getByLabelText("Amount owed")).toBeDefined();
  },
};

export const NewHomeDark: Story = { ...NewHome, globals: { theme: "dark" } };

/** A saved pair, held in different shares: both kept and shown, and no switch to take the mortgage off. */
export const SavedPair: Story = {
  args: {
    initial: homeFormFromPair({
      property: {
        id: "p1",
        name: "Home",
        type: "Property",
        accountSubtype: "home",
        balance: 350_000,
        ownership: "joint",
        sharePercent: 50,
      },
      mortgage: {
        id: "m1",
        name: "Nationwide",
        type: "Mortgage",
        accountSubtype: "residential_mortgage",
        balance: -200_000,
        linkedAccountId: "p1",
        ownership: "sole",
      },
    }),
    savedMortgage: true,
    showsOwnership: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("switch", { name: "There is a mortgage on it" })).toBeNull();
    await expect(
      canvas.getByRole("switch", { name: "I already owned this before I added it" }),
    ).not.toBeChecked();
    await expect(canvas.getByRole("button", { name: "Delete the mortgage" })).toBeDefined();
    await expect(canvas.getAllByLabelText("Ownership")).toHaveLength(2);
  },
};

export const SavedPairDark: Story = { ...SavedPair, globals: { theme: "dark" } };
