import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "@storybook/test";
import { Button, IconButton } from "../../primitives/Button/Button";
import { domAs } from "../../testing";
import { sharedConditions } from "../../tokens/breakpoints";
import { PageHeader } from "./PageHeader";

const meta: Meta<typeof PageHeader> = {
  title: "3. Patterns/PageHeader",
  component: PageHeader,
  parameters: {
    layout: "padded",
  },
  args: {
    title: "Debt payoff",
    description: "See how extra payments change your payoff date and the interest you pay.",
    actions: <Button size="sm">Add debt</Button>,
  },
};

export default meta;
type Story = StoryObj<typeof PageHeader>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole("heading", { level: 1, name: "Debt payoff" }),
    ).toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: "Add debt" })).toBeInTheDocument();
  },
};

const primaryAndSecondaryArgs = {
  title: "Your budget",
  description: "What comes in, what goes out and what is left each month.",
  actions: (
    <>
      <Button size="sm" variant="secondary">
        Export
      </Button>
      <Button size="sm">Edit budget</Button>
    </>
  ),
};

const primaryAndSecondaryPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getAllByRole("button")).toHaveLength(2);
  await expect(canvas.getByRole("button", { name: "Edit budget" })).toBeInTheDocument();
  await expect(canvas.queryByRole("note")).toBeNull();
};

/**
 * The one `actions` slot holds one primary and at most one secondary. The description is one
 * line. There is no notice slot: the page's notice sits at the foot of its first projection.
 */
export const PrimaryAndSecondary: Story = {
  args: primaryAndSecondaryArgs,
  play: primaryAndSecondaryPlay,
};

export const PrimaryAndSecondaryDark: Story = {
  args: primaryAndSecondaryArgs,
  globals: { theme: "dark" },
  play: primaryAndSecondaryPlay,
};

const withOrbsArgs = {
  title: "Your savings",
  description: "Your balances, what you save each month and where it could get to.",
  orbs: "savings" as const,
  actions: <Button size="sm">Add account</Button>,
};

const withOrbsPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  // The page icon is gone (G10); the orbs sit top right, hidden from assistive technology.
  await expect(canvas.queryByTestId("page-header-illustration")).toBeNull();
  const group = domAs(canvasElement.querySelector("header > [data-orb-group]"), HTMLElement);
  await expect(group).toHaveAttribute("aria-hidden", "true");
  await expect(group.querySelectorAll("[tabindex], a, button")).toHaveLength(0);
  await expect(canvasElement.querySelectorAll("h1")).toHaveLength(1);
  // Beside text only: the orbs never cover the action.
  const action = canvas.getByRole("button", { name: "Add account" }).getBoundingClientRect();
  for (const orb of group.querySelectorAll<HTMLElement>("[data-orb]")) {
    if (getComputedStyle(orb).display === "none") {
      continue;
    }
    const box = orb.getBoundingClientRect();
    const overlaps =
      box.left < action.right &&
      box.right > action.left &&
      box.top < action.bottom &&
      box.bottom > action.top;
    await expect(overlaps).toBe(false);
  }
};

/** The orbs for the page's area, top right beside the title (A4). Settings has none. */
export const WithOrbs: Story = {
  args: withOrbsArgs,
  play: withOrbsPlay,
};

export const WithOrbsDark: Story = {
  args: withOrbsArgs,
  globals: { theme: "dark" },
  play: withOrbsPlay,
};

/** At 375 the orbs sit at the h1's end and the h1 stops short of them. */
export const WithOrbsPhone: Story = {
  globals: { viewport: { value: "mobile1" } },
  args: withOrbsArgs,
  play: withOrbsPlay,
};

/** Forced colours: the orbs leave; the h1 and lead stay. Chromatic renders it with them on. */
export const WithOrbsForcedColours: Story = {
  args: withOrbsArgs,
  parameters: { chromatic: { forcedColors: "active" } },
  play: async ({ canvasElement }) => {
    const forced = window.matchMedia("(forced-colors: active)").matches;
    const group = domAs(canvasElement.querySelector("[data-orb-group]"), HTMLElement);
    await expect(getComputedStyle(group).display === "none").toBe(forced);
    await expect(
      within(canvasElement).getByRole("heading", {
        level: 1,
        name: "Your savings",
      }),
    ).toBeVisible();
  },
};

/** Settings: no orbs and no room kept for them. */
export const Settings: Story = {
  args: {
    title: "Settings",
    description: "Your details, how you sign in and your data.",
    orbs: "settings",
    actions: undefined,
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector("[data-orb-group]")).toBeNull();
  },
};

export const SampleDataBadge: Story = {
  args: {
    title: "Home",
    description: "Where you stand this month. Sample data.",
    badge: "Sample data",
    actions: undefined,
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("Sample data")).toBeInTheDocument();
  },
};

/** A small control on the title's line (the app's page help icon, 18 Dec 2026): no row of its own. */
export const TitleAside: Story = {
  args: {
    title: "Budget",
    description: "Your income, spending and how long your money lasts.",
    actions: undefined,
    titleAside: (
      <IconButton label="How this page works" size="sm">
        <span aria-hidden="true">i</span>
      </IconButton>
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const heading = canvas.getByRole("heading", { level: 1, name: "Budget" });
    const help = canvas.getByRole("button", { name: "How this page works" });
    // Beside the heading, not inside it.
    await expect(heading.contains(help)).toBe(false);
    await expect(heading.parentElement?.contains(help)).toBe(true);
  },
};

export const TitleAsideDark: Story = {
  ...TitleAside,
  globals: { theme: "dark" },
};

export const TitleOnly: Story = {
  args: { description: undefined, actions: undefined },
};

export const LongContent: Story = {
  args: {
    title: "Mortgage overpayment and remortgage planning for 2026/27",
    description:
      "Compare overpaying with saving, test a higher renewal rate and see what each choice does to your balance, monthly payment and total interest over the term.",
    badge: "Sample data",
  },
};

/**
 * Phone sweep 4: on a phone the header reads h1, description, then the actions, so actions never
 * sit between the h1 and its description. From md too the actions sit under the text.
 */
const phonePlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const title = canvas.getByRole("heading", { level: 1, name: "Your budget" });
  const description = canvas.getByText("Your income, spending and how long your money lasts.");
  const action = canvas.getByRole("button", { name: "Edit budget" });
  const titleBox = title.getBoundingClientRect();
  const descriptionBox = description.getBoundingClientRect();
  const actionBox = action.getBoundingClientRect();
  if (window.innerWidth < 768) {
    await expect(descriptionBox.top >= titleBox.bottom - 1).toBe(true);
    await expect(actionBox.top >= descriptionBox.bottom - 1).toBe(true);
  } else {
    // From md the actions drop under the description too (W1 spec 4).
    await expect(actionBox.top >= descriptionBox.bottom - 1).toBe(true);
  }
};

/** 375px wide: the h1, then the description, then the action on its own row. */
const phone375 = {
  viewports: {
    phone375: {
      name: "Phone 375",
      styles: { width: "375px", height: "812px" },
      type: "mobile",
    },
  },
};

export const PhoneTitleAndAction: Story = {
  globals: { viewport: { value: "phone375" } },
  args: {
    title: "Your budget",
    description: "Your income, spending and how long your money lasts.",
    actions: <Button variant="outline">Edit budget</Button>,
  },
  parameters: { viewport: phone375 },
  play: phonePlay,
};

export const PhoneTitleAndActionDark: Story = {
  ...PhoneTitleAndAction,
  globals: { ...PhoneTitleAndAction.globals, theme: "dark" },
};

/**
 * A long title on a phone keeps the full width and the action drops under it, so the two never
 * overlap and the h1 is not squeezed into a narrow column (phone audit P01, P03).
 */
const phoneLongTitlePlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const header = domAs(canvasElement.querySelector("header"), HTMLElement);
  // Nothing runs off the side: the header is no wider than its container.
  await expect(header.scrollWidth <= header.clientWidth + 1).toBe(true);
  const title = canvas.getByRole("heading", { level: 1 }).getBoundingClientRect();
  const action = canvas.getByRole("button", { name: "Edit details" }).getBoundingClientRect();
  await expect(action.top >= title.bottom - 1).toBe(true);
};

export const PhoneLongTitle: Story = {
  globals: { viewport: { value: "mobile1" } },
  args: {
    title: "Pension contributions and income above £100,000",
    description: "How pension contributions change tax on income over £100,000.",
    actions: <Button variant="outline">Edit details</Button>,
  },
  play: phoneLongTitlePlay,
};

export const PhoneLongTitleDark: Story = {
  ...PhoneLongTitle,
  globals: { ...PhoneLongTitle.globals, theme: "dark" },
};

/**
 * A phone in landscape (812x375): under 480px tall the header goes compact, the
 * description visually hidden (still read by screen readers) and a smaller h1, so the h1 and the
 * headline figure share the first view (P78).
 * The play checks the rule against the viewport it runs in, so it holds at any size.
 */
const landscapePlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  // The same query the recipe uses (short, landscape and a coarse pointer), so the play checks the
  // compact header on a touch phone and the full header on a short desktop window or in
  // Storybook's Chromium, which has a fine pointer. The recipe test covers the rule itself.
  const short = window.matchMedia(sharedConditions.shortViewport.replace(/^@media\s+/, "")).matches;
  const description = canvas.getByText("See everything you own and owe in one place.");
  // The description is visually hidden, never display none, so screen readers still hear it.
  await expect(getComputedStyle(description).display).not.toBe("none");
  await expect(getComputedStyle(description).position === "absolute").toBe(short);
  await expect(canvas.getByRole("heading", { level: 1, name: "Your accounts" })).toBeVisible();
};

export const PhoneLandscape: Story = {
  globals: { viewport: { value: "phoneLandscape" } },
  args: {
    title: "Your accounts",
    description: "See everything you own and owe in one place.",
    actions: <Button size="sm">Add account</Button>,
  },
  parameters: {
    viewport: {
      viewports: {
        phoneLandscape: {
          name: "Phone landscape",
          styles: { width: "812px", height: "375px" },
          type: "mobile",
        },
      },
    },
  },
  play: landscapePlay,
};

export const PhoneLandscapeDark: Story = {
  ...PhoneLandscape,
  globals: { ...PhoneLandscape.globals, theme: "dark" },
};

/** A phone with orbs and a title that wraps: the control follows its last word, clear of the orbs. */
export const TitleAsidePhoneWithOrbs: Story = {
  globals: { viewport: { value: "phone375" } },
  args: {
    ...withOrbsArgs,
    title: "Your savings and retirement plan",
    actions: undefined,
    titleAside: TitleAside.args?.titleAside,
  },
  parameters: { viewport: phone375 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const heading = canvas.getByRole("heading", { level: 1 });
    const help = canvas
      .getByRole("button", { name: "How this page works" })
      .getBoundingClientRect();
    const orbs = canvasElement.querySelector("[data-orb-group]")?.getBoundingClientRect();
    // Straight after the title's last word, on its line, and left of the orbs.
    const text = document.createRange();
    text.selectNodeContents(heading);
    const lines = [...text.getClientRects()];
    const last = lines.at(-1);
    await expect(help.left).toBeGreaterThanOrEqual(last?.right ?? Infinity);
    await expect(help.left - (last?.right ?? 0)).toBeLessThanOrEqual(24);
    await expect(help.bottom > (last?.top ?? Infinity) && help.top < (last?.bottom ?? 0)).toBe(
      true,
    );
    if (orbs) {
      await expect(help.right <= orbs.left + 1).toBe(true);
    }
  },
};

/** One long word on a narrow phone: with no room for both on a line, the control still goes with it. */
export const TitleAsideOneWordNarrow: Story = {
  ...TitleAsidePhoneWithOrbs,
  args: { ...TitleAsidePhoneWithOrbs.args, title: "Self Assessment" },
  decorators: [
    (Story) => (
      <div style={{ width: "272px" }}>
        <Story />
      </div>
    ),
  ],
};
