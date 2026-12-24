import { css } from "@repo/ui/styled-system/css";
import type { Decorator, Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { BusinessSpaceContext } from "~/hooks/useSpaces";
import { SpaceSwitch } from "./SpaceSwitch";

const LONG = "The Very Long Example Trading Company of Somewhere Ltd";

/** The space the app shell would provide, with `parameters.businessName` as the business. */
const withBusiness: Decorator = (Story, { parameters }) => (
  <BusinessSpaceContext.Provider
    value={{ canSwitch: true, businessName: String(parameters.businessName) }}
  >
    <div className={css({ minHeight: "280px" })}>
      <Story />
    </div>
  </BusinessSpaceContext.Provider>
);

/** Personal or the business: which one the page is in, and the way to the other. */
const meta: Meta<typeof SpaceSwitch> = {
  title: "3. Patterns/Navigation/SpaceSwitch",
  component: SpaceSwitch,
  tags: ["autodocs", "visual"],
  decorators: [withBusiness],
  parameters: { businessName: "Acme Ltd" },
};
export default meta;
type Story = StoryObj<typeof SpaceSwitch>;

export const Open: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /^Personal/ }));
    const business = canvas.getByRole("link", { name: /Acme Ltd/ });
    // The panel fades in.
    await waitFor(() => expect(business).toBeVisible());
  },
};
export const OpenDark: Story = { ...Open, globals: { theme: "dark" } };

/** A long name is cut short in the bar, and is whole in the list. */
export const LongName: Story = {
  parameters: {
    businessName: LONG,
    router: {
      location: { pathname: "/app/business", search: "", hash: "", state: null, key: "story" },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const button = canvas.getByRole("button", { name: /^The Very Long/ });
    await userEvent.click(button);
    await expect(button.getBoundingClientRect().width).toBeLessThan(320);
  },
};
