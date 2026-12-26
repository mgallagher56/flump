import type { Meta, StoryObj } from "@storybook/react";
import { articleItems } from "../AppSearch/searchItems";
import { SearchAnswer } from "./SearchAnswer";

const [item] = articleItems({
  enabledPages: ["budget"],
  features: null,
  country: "GB",
  business: false,
  hasBusiness: false,
  isExample: false,
});

const meta: Meta<typeof SearchAnswer> = {
  title: "3. Patterns/Navigation/SearchAnswer",
  component: SearchAnswer,
  args: { item, theme: "light", onBack: () => {}, onLeave: () => {} },
};
export default meta;
type Story = StoryObj<typeof SearchAnswer>;

export const Article: Story = {};
export const ArticleDark: Story = { globals: { theme: "dark" } };
