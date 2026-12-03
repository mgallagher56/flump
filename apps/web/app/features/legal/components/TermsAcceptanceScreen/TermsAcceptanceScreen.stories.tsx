import type { Meta, StoryObj } from "@storybook/react";
import { createRoutesStub } from "react-router";
import { expect, within } from "storybook/test";
import type { TermsStatus } from "~/features/legal/terms";
import { TermsAcceptanceScreen } from "./TermsAcceptanceScreen";

const page = (version: string, path: string, changed = false) => ({
  version,
  updated: "25 November 2026",
  effectiveFrom: "2026-11-25",
  path,
  changed,
});

const firstTime: TermsStatus = {
  required: true,
  agreed: false,
  firstTime: true,
  terms: page("0.1", "/terms"),
  privacyNotice: page("0.2", "/privacy"),
};

const meta: Meta<typeof TermsAcceptanceScreen> = {
  title: "3. Patterns/Legal/TermsAcceptanceScreen",
  component: TermsAcceptanceScreen,
  args: {
    status: firstTime,
    marketingOrigin: "https://example.com",
    next: "/app",
    download: async () => undefined,
  },
  parameters: { layout: "fullscreen" },
  // The screen posts a form and the delete section uses a fetcher: both need a router.
  decorators: [
    (Story) => {
      const Stub = createRoutesStub([{ path: "/", Component: Story, action: async () => null }]);
      return <Stub initialEntries={["/"]} />;
    },
  ],
};

export default meta;
type Story = StoryObj<typeof TermsAcceptanceScreen>;

export const FirstTime: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      (await canvas.findAllByRole("heading", { name: "Please read and agree to our terms" }))[0],
    ).toBeDefined();
    await expect(canvas.getAllByRole("button", { name: "Agree and continue" })[0]).toBeDefined();
    await expect(canvas.queryByRole("checkbox")).toBeNull();
    const welcome = canvas.getAllByTestId("terms-welcome-panel")[0] as HTMLElement;
    await expect(welcome.getAttribute("aria-hidden")).toBeNull();
    await expect(
      within(welcome).getByText("Welcome to Flump").closest('[aria-hidden="true"]'),
    ).toBeNull();
    await expect(
      welcome.querySelector('svg[data-variant="document"]')?.closest('[aria-hidden="true"]'),
    ).not.toBeNull();
    await expect(
      welcome.querySelector("[data-orb-tone]")?.closest('[aria-hidden="true"]'),
    ).not.toBeNull();
  },
};

export const FirstTimeForcedColours: Story = {
  parameters: { chromatic: { forcedColors: "active" } },
  play: async (context) => {
    await FirstTime.play?.(context);
    const forced = window.matchMedia("(forced-colors: active)").matches;
    const welcome = within(context.canvasElement).getAllByTestId(
      "terms-welcome-panel",
    )[0] as HTMLElement;
    const orbs = welcome.querySelector("[data-orb-tone]")?.parentElement as HTMLElement | null;
    await expect(orbs).not.toBeNull();
    await expect(getComputedStyle(orbs as HTMLElement).display === "none").toBe(forced);
  },
};

export const TermsChanged: Story = {
  args: {
    status: { ...firstTime, firstTime: false, terms: page("0.2", "/terms", true) },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByTestId("terms-welcome-panel")).toBeNull();
  },
};

export const PrivacyNoticeChanged: Story = {
  args: {
    status: { ...firstTime, firstTime: false, privacyNotice: page("0.3", "/privacy", true) },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect((await canvas.findAllByRole("button", { name: "Continue" }))[0]).toBeDefined();
    await expect(canvas.queryByTestId("terms-welcome-panel")).toBeNull();
  },
};

export const ChangeComingUp: Story = {
  args: {
    status: {
      ...firstTime,
      required: false,
      firstTime: false,
      terms: { ...page("0.2", "/terms", true), effectiveFrom: "2026-12-09" },
    },
  },
};

export const ChangedWhileReading: Story = {
  args: { error: "changed" },
};

/** A brand-new account has nothing to download: the line and the sections offer deletion only. */
export const NothingToDownload: Story = {
  args: { offerDownload: false },
};
