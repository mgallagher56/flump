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

/**
 * `dataStack` (TermsAcceptanceScreen.styles.ts) reaches into the Settings sections it reuses. This
 * fails if a Settings restyle stops those selectors matching: each section's header drops its rule,
 * its icon tile is hidden, and its card fits its content instead of the column.
 */
const expectQuietDataRows = async (canvasElement: HTMLElement, sections: number) => {
  const stack = within(canvasElement).getByTestId("terms-data-actions");
  const headers = stack.querySelectorAll<HTMLElement>('section > [id$="-header"]');
  const tiles = stack.querySelectorAll<HTMLElement>("[data-tile-tone]");
  const cards = stack.querySelectorAll<HTMLElement>("[data-card]");
  await expect(stack.querySelectorAll("section")).toHaveLength(sections);
  await expect(headers).toHaveLength(sections);
  await expect(tiles).toHaveLength(sections);
  await expect(cards).toHaveLength(sections);
  for (const header of headers) {
    await expect(getComputedStyle(header).borderBottomWidth).toBe("0px");
  }
  for (const tile of tiles) {
    await expect(getComputedStyle(tile).display).toBe("none");
  }
  const column = stack.getBoundingClientRect().width;
  for (const card of cards) {
    await expect(card.getBoundingClientRect().width).toBeLessThan(column);
  }
};

export const FirstTime: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByRole("heading", { name: "Please read and agree to our terms" }),
    ).toBeDefined();
    await expect(canvas.getByRole("button", { name: "Agree and continue" })).toBeDefined();
    await expect(canvas.queryByRole("checkbox")).toBeNull();
    const welcome = canvas.getByTestId("terms-welcome-panel");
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
    await expectQuietDataRows(canvasElement, 2);
  },
};

export const FirstTimeForcedColours: Story = {
  parameters: { chromatic: { forcedColors: "active" } },
  play: async (context) => {
    await FirstTime.play?.(context);
    const forced = window.matchMedia("(forced-colors: active)").matches;
    const welcome = within(context.canvasElement).getByTestId("terms-welcome-panel");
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
    await expect(await canvas.findByRole("button", { name: "Continue" })).toBeDefined();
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
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole("button", { name: "Delete account" });
    await expectQuietDataRows(canvasElement, 1);
  },
};
