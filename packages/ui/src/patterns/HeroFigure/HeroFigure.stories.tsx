import type { FigureWorking } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "@storybook/test";
import { css } from "../../../styled-system/css";
import { Button } from "../../primitives/Button/Button";
import { isTransparentColour } from "../../testing";
import { HeroFigure } from "./HeroFigure";

const meta: Meta<typeof HeroFigure> = {
  title: "3. Patterns/HeroFigure",
  component: HeroFigure,
  parameters: { layout: "padded" },
  args: {
    label: "Net worth",
    value: 241_000,
  },
  decorators: [
    (Story) => (
      <div className={css({ maxWidth: "40rem" })}>
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof HeroFigure>;

const heroPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const group = canvas.getByRole("group", { name: "Net worth" });
  await expect(group).toHaveAttribute("data-tone", "hero");
  await expect(canvas.getByText("£241,000")).toBeInTheDocument();
  await expect(canvasElement.querySelectorAll('[data-tone="hero"]')).toHaveLength(1);
  // No decoration: the disc crossed the sub-line on a phone (round 4).
  await expect(canvasElement.querySelector('[data-decorative="true"]')).toBeNull();
};

export const Default: Story = { globals: { theme: "light" }, play: heroPlay };

export const Dark: Story = { globals: { theme: "dark" }, play: heroPlay };

const deltaArgs = {
  delta: { direction: "up" as const, text: "+£1,240 since last month" },
};

const deltaPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByText("+£1,240 since last month")).toBeInTheDocument();
  await expect(canvas.getByText("Up")).toBeInTheDocument();
};

/** One delta under the value, as an arrow plus text so meaning never rests on colour. */
export const WithDelta: Story = {
  args: deltaArgs,
  globals: { theme: "light" },
  play: deltaPlay,
};

export const WithDeltaDark: Story = {
  args: deltaArgs,
  globals: { theme: "dark" },
  play: deltaPlay,
};

const besideArgs = {
  value: 123_514,
  changeBeside: { direction: "down" as const, text: "£3,000 since October" },
  subline: "Not counting your student loan.",
};

/** Net worth history: the change smaller beside the figure, what is left out under both. */
export const WithChangeBeside: Story = { args: besideArgs, globals: { theme: "light" } };

export const WithChangeBesideDark: Story = { args: besideArgs, globals: { theme: "dark" } };

/** One short sub-line instead of a delta. */
export const WithSubline: Story = {
  args: {
    label: "Left over each month",
    value: 420,
    subline: "After bills, debts and saving",
  },
};

const NotSetAction = () => (
  <Button size="sm" variant="secondary">
    Add an account
  </Button>
);

const unsetArgs = {
  value: null,
  emptyPrompt: "Add your accounts to see your net worth.",
  emptyAction: <NotSetAction />,
};

const unsetPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvasElement.querySelector('[data-tone="hero"]')).toBeNull();
  await expect(canvas.getByText("Not set")).toBeInTheDocument();
  await expect(canvas.getByText("Add your accounts to see your net worth.")).toBeInTheDocument();
  const action = canvas.getByRole("button", { name: "Add an account" });
  await userEvent.tab();
  await expect(action).toHaveFocus();
};

/** Unknown value: no hero; a plain block with "Not set" and one setup prompt (P2.3, P3). */
export const NotSet: Story = {
  args: unsetArgs,
  globals: { theme: "light" },
  play: unsetPlay,
};

export const NotSetDark: Story = {
  args: unsetArgs,
  globals: { theme: "dark" },
  play: unsetPlay,
};

/** At 375px the fluid figure stays on one line with no horizontal overflow. */
export const Phone: Story = {
  globals: { viewport: { value: "mobile1" } },
  args: { value: -1_234_567, ...deltaArgs },
  play: async ({ canvasElement }) => {
    const group = within(canvasElement).getByRole("group", {
      name: "Net worth",
    });
    await expect(group.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth);
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
    // The figure sits on one line: never "£1,234,56 / 7" (phone audit P43).
    const figure = group.querySelector("[class*='numeric.hero']") as HTMLElement;
    const lineHeight = Number.parseFloat(getComputedStyle(figure).lineHeight);
    await expect(figure.getBoundingClientRect().height).toBeLessThan(lineHeight * 1.5);
  },
};

export const PhoneDark: Story = {
  ...Phone,
  globals: { ...Phone.globals, theme: "dark" },
};

/**
 * At 200% text (the root font size doubled, as the phone sweep and browser text zoom do) the figure
 * steps down so it stays inside its card on one line (phone sweep 4).
 */
export const PhoneLargeText: Story = {
  globals: { viewport: { value: "mobile1" } },
  args: { value: 641_700, ...deltaArgs },
  play: async ({ canvasElement }) => {
    const root = document.documentElement;
    const before = root.style.fontSize;
    root.style.fontSize = "200%";
    try {
      const group = within(canvasElement).getByRole("group", {
        name: "Net worth",
      });
      const figure = group.querySelector("[class*='numeric.hero']") as HTMLElement;
      await waitFor(() =>
        expect(figure.getBoundingClientRect().right).toBeLessThanOrEqual(
          group.getBoundingClientRect().right,
        ),
      );
      await expect(figure.scrollWidth).toBeLessThanOrEqual(figure.clientWidth + 1);
      const lineHeight = Number.parseFloat(getComputedStyle(figure).lineHeight);
      await expect(figure.getBoundingClientRect().height).toBeLessThan(lineHeight * 1.5);
    } finally {
      root.style.fontSize = before;
    }
  },
};

export const PhoneLargeTextDark: Story = {
  ...PhoneLargeText,
  globals: { ...PhoneLargeText.globals, theme: "dark" },
};

/**
 * A page whose answer is an estimate (take-home pay, an estimated tax bill) names it inside the
 * hero. Saved figures never carry the label.
 */
export const WithEstimateLabel: Story = {
  args: {
    label: "Monthly take-home pay",
    value: 2912,
    estimateLabel: "Unverified estimate",
    subline: "After tax and deductions",
  },
  globals: { theme: "light" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const group = canvas.getByRole("group", { name: "Monthly take-home pay" });
    await expect(within(group).getByText("Unverified estimate")).toBeVisible();
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  },
};
export const WithEstimateLabelDark: Story = {
  ...WithEstimateLabel,
  globals: { theme: "dark" },
};

/** UX extra C: the hero explains how it is worked out in an InfoTip beside the label. */
export const WithExplain: Story = {
  args: { explain: "What you own minus your debts, from your saved balances." },
  globals: { theme: "light" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const trigger = canvas.getByRole("button", { name: /^About / });
    // Owner answer 5: the glyph on a soft see-through tint with no stamp shadow, a visible ring
    // on keyboard focus.
    const glyph = trigger.querySelector("svg");
    if (!glyph) {
      throw new Error("Info glyph missing");
    }
    await expect(getComputedStyle(glyph).boxShadow).toBe("none");
    await expect(isTransparentColour(getComputedStyle(glyph).backgroundColor)).toBe(false);
    await userEvent.tab();
    await expect(trigger).toHaveFocus();
    await expect(getComputedStyle(trigger).outlineStyle).not.toBe("none");
    await userEvent.click(trigger);
    // The popover fades in, so wait for it rather than checking at once.
    await waitFor(() =>
      expect(
        within(document.body).getByText("What you own minus your debts, from your saved balances."),
      ).toBeVisible(),
    );
  },
};
export const WithExplainDark: Story = {
  ...WithExplain,
  globals: { theme: "dark" },
};

/** A small drawing beside the figure (the Home trend bars): beside it on a wide card. */
const asideArgs = {
  aside: (
    <span
      className={css({
        display: "block",
        width: "24",
        height: "12",
        borderWidth: "1px",
        borderColor: "currentColor",
      })}
      data-testid="hero-aside"
    />
  ),
};

const asidePlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const group = canvas.getByRole("group", { name: "Net worth" });
  const aside = canvas.getByTestId("hero-aside");
  await expect(group).toContainElement(aside);
  // Beside the figure on this 40rem card: the aside's top is above the figure's bottom.
  const figure = canvas.getByText("£241,000");
  await expect(aside.getBoundingClientRect().top).toBeLessThan(
    figure.getBoundingClientRect().bottom,
  );
};

export const WithAside: Story = {
  args: asideArgs,
  globals: { theme: "light" },
  play: asidePlay,
};

export const WithAsideDark: Story = {
  args: asideArgs,
  globals: { theme: "dark" },
  play: asidePlay,
};

const asidePhonePlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const aside = canvas.getByTestId("hero-aside");
  const figure = canvas.getByText("£241,000");
  // Under the figure on a phone, never squeezed beside it.
  await expect(aside.getBoundingClientRect().top).toBeGreaterThanOrEqual(
    figure.getBoundingClientRect().bottom,
  );
};

/** At 375px the aside goes under the figure. */
export const WithAsidePhone: Story = {
  args: asideArgs,
  globals: { viewport: { value: "mobile1" }, theme: "light" },
  play: asidePhonePlay,
};

export const WithAsidePhoneDark: Story = {
  ...WithAsidePhone,
  globals: { ...WithAsidePhone.globals, theme: "dark" },
};

/** App redesign 2.3: the hero at 24px, the figure grain over lit corners, the primary glow. */
const surfacePlay =
  (base: Story, theme: "light" | "dark", grain: "figure" | "standard"): Story["play"] =>
  async (ctx) => {
    await base.play?.(ctx);
    const block = ctx.canvasElement.querySelector<HTMLElement>(`[data-grain="${grain}"]`);
    const style = getComputedStyle(block as HTMLElement);
    await expect(style.backgroundImage).toContain(`grain-${grain}-${theme}`);
    await expect(style.borderTopLeftRadius).toBe(grain === "figure" ? "24px" : "20px");
    await expect(style.boxShadow).toContain("inset");
  };

export const SurfaceLight: Story = {
  ...Default,
  play: surfacePlay(Default, "light", "figure"),
};
export const SurfaceDark: Story = {
  ...Dark,
  play: surfacePlay(Dark, "dark", "figure"),
};

const heroWorking: FigureWorking = {
  kind: "sum",
  figureLabel: "net worth",
  parts: [
    { labelKey: "own", label: "what you own", sign: "+", amount: 420_000 },
    { labelKey: "owe", label: "what you owe", sign: "-", amount: 179_000 },
  ],
  total: 241_000,
};

const workingPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const body = within(canvasElement.ownerDocument.body);
  const trigger = canvas.getByRole("button", {
    name: "How net worth is worked out",
  });
  await expect(trigger).toHaveAttribute("data-working-id", "hero-figure-working");
  await userEvent.click(trigger);
  const dialog = await body.findByRole("dialog", {
    name: "How this is worked out",
  });
  await expect(dialog).toHaveTextContent("What you own £420,000");
  // Each row is the label then the amount. The text content includes the spoken "minus" and
  // "equals" beside each sign.
  await expect(dialog).toHaveTextContent(
    "What you own £420,000−minus What you owe £179,000=equals Net worth £241,000",
  );
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
};

export const WithWorking: Story = {
  args: { working: heroWorking },
  globals: { theme: "light" },
  play: workingPlay,
};

export const WithWorkingDark: Story = {
  ...WithWorking,
  globals: { theme: "dark" },
};
export const NotSetSurfaceLight: Story = {
  ...NotSet,
  play: surfacePlay(NotSet, "light", "standard"),
};
export const NotSetSurfaceDark: Story = {
  ...NotSetDark,
  play: surfacePlay(NotSetDark, "dark", "standard"),
};
