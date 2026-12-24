import type { Meta, StoryObj } from "@storybook/react";
import { BringFiguresOffer } from "./BringFiguresOffer";

const meta: Meta<typeof BringFiguresOffer> = {
  title: "6. Pages/Dashboard/BringFiguresOffer",
  tags: ["visual"],
  component: BringFiguresOffer,
};
export default meta;
type Story = StoryObj<typeof BringFiguresOffer>;

export const Offer: Story = {};

export const OfferDark: Story = { tags: ["!visual"], globals: { theme: "dark" } };
