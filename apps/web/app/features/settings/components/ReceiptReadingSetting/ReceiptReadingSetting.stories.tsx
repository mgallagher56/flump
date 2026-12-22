import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { ReceiptReadingSetting } from "./ReceiptReadingSetting";

const clientFor = (optedIn: boolean) => ({
  status: async () => ({ enabled: true, optedIn }),
  setConsent: async (enabled: boolean) => ({ enabled: true, optedIn: enabled }),
});

const meta: Meta<typeof ReceiptReadingSetting> = {
  title: "3. Patterns/Settings/ReceiptReadingSetting",
  component: ReceiptReadingSetting,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <RolloutFeaturesContext.Provider value={["receiptReading"]}>
        <Story />
      </RolloutFeaturesContext.Provider>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof ReceiptReadingSetting>;

const play: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await userEvent.click(await canvas.findByRole("switch", { name: "Receipt reading" }));
  await expect(await canvas.findByText("Receipt reading turned off.")).toBeVisible();
};
export const On: Story = { args: { client: clientFor(true) }, play };
export const OnDark: Story = { ...On, globals: { theme: "dark" } };
export const Off: Story = { args: { client: clientFor(false) } };
