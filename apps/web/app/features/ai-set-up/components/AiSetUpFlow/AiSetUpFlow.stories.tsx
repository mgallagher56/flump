import { AI_SET_UP } from "@flump/copy/aiSetUp";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { DEFAULT_PROFILE } from "~/hooks/useUserProfile";
import { forgetAiSetUpVisit, updateAiSetUpVisit } from "../../aiSetUpVisit";
import { AI_SET_UP_OPEN, ARRIVING, CLAUDE, CONNECTED, FRESH, TO_CHECK } from "../../testing";
import { AiSetUpFlow } from "./AiSetUpFlow";

const answers = {
  dataSets: [],
  showPersonalDetails: false,
  version: 1,
  updatedAt: "2026-12-24T10:00:00.000Z",
};

const meta: Meta<typeof AiSetUpFlow> = {
  title: "6. Pages/AI set-up/AiSetUpFlow",
  tags: ["visual"],
  component: AiSetUpFlow,
  parameters: { layout: "fullscreen" },
  args: {
    address: "https://api.flump.io/mcp",
    asked: null,
    facts: { setUpDone: false, leftOut: ["salary", "region", "age"] },
    progress: FRESH,
  },
  decorators: [
    (Story) => (
      <RolloutFeaturesContext.Provider value={AI_SET_UP_OPEN}>
        <main>
          <Story />
        </main>
      </RolloutFeaturesContext.Provider>
    ),
  ],
  beforeEach: () => {
    updateAiSetUpVisit(DEFAULT_PROFILE.userId, { app: "claude", agreed: true, finishing: false });
    const realFetch = window.fetch;
    window.fetch = async () => Response.json(answers);
    return () => {
      window.fetch = realFetch;
      forgetAiSetUpVisit();
    };
  },
};
export default meta;
type Story = StoryObj<typeof AiSetUpFlow>;

const dark = { theme: "dark" };

export const App: Story = {
  beforeEach: () => updateAiSetUpVisit(DEFAULT_PROFILE.userId, { app: null, agreed: false }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: AI_SET_UP.next })).toBeDisabled();
    await expect(canvas.getByRole("radio", { name: /Gemini/ })).toBeDisabled();
  },
};

export const AppDark: Story = { tags: ["!visual"], ...App, globals: dark };

export const Before: Story = { args: { asked: "before" } };

export const BeforeDark: Story = { tags: ["!visual"], ...Before, globals: dark };

export const BeforeWithPlus: Story = {
  args: { asked: "before", progress: { ...FRESH, plus: true } },
};

export const Data: Story = {
  args: { progress: { ...FRESH, plus: true } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const accounts = canvas.getByTestId("ai-set-up-data-accounts");
    await expect(accounts).not.toBeChecked();
    await userEvent.click(accounts);
    await expect(await canvas.findByRole("button", { name: AI_SET_UP.next })).toBeEnabled();
  },
};

export const DataDark: Story = { tags: ["!visual"], ...Data, globals: dark };

export const Connect: Story = { args: { progress: { ...CONNECTED, apps: [] } } };

export const ConnectDark: Story = { tags: ["!visual"], ...Connect, globals: dark };

export const Approve: Story = {
  args: { progress: { ...CONNECTED, apps: [{ ...CLAUDE, status: "pending" }] } },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const dialog = await body.findByRole("dialog");
    await waitFor(() => expect(dialog).toBeVisible());
  },
};

export const ApproveDark: Story = { tags: ["!visual"], ...Approve, globals: dark };

export const Send: Story = { args: { progress: CONNECTED } };

export const SendDark: Story = { tags: ["!visual"], ...Send, globals: dark };

export const Arriving: Story = { args: { progress: ARRIVING } };

export const ArrivingDark: Story = { tags: ["!visual"], ...Arriving, globals: dark };

export const Check: Story = { args: { progress: TO_CHECK } };

export const CheckFailed: Story = {
  tags: ["!visual"],
  args: { progress: null },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("button", { name: AI_SET_UP.tryAgain }),
    ).toBeVisible();
  },
};
