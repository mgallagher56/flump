import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import type { FC } from "react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { CHECK_IN_ACCOUNTS, CHECK_IN_DETAILS } from "../../fixtures";
import { useCheckIn } from "../../useCheckIn";
import type { SaveSnapshot } from "../../useSaveSnapshot";
import { CheckInStep } from "./CheckInStep";
import type { CheckInStepLayout } from "./CheckInStep";

interface DemoProps {
  accountId: string;
  layout: CheckInStepLayout;
  onSave: SaveSnapshot;
}

const Demo: FC<DemoProps> = ({ accountId, layout, onSave }) => {
  const checkIn = useCheckIn({
    accounts: CHECK_IN_ACCOUNTS,
    accountDetails: CHECK_IN_DETAILS,
    month: "2026-11",
    open: true,
    onSave,
  });
  const step = checkIn.steps.find((s) => s.accountId === accountId);
  if (!step) {
    return null;
  }
  return (
    <CheckInStep
      checkIn={checkIn}
      layout={layout}
      onAnswer={(s, a) => void checkIn.confirm(s, a)}
      onRetry={(s) => void checkIn.retry(s)}
      step={step}
    />
  );
};

const [everyday, , mortgage] = CHECK_IN_ACCOUNTS.map((a) => a.id) as [string, string, string];

const meta: Meta<typeof Demo> = {
  title: "3. Patterns/Snapshot/CheckInStep",
  component: Demo,
  parameters: { layout: "padded" },
  args: { accountId: everyday, layout: "card", onSave: fn(async () => true) },
};

export default meta;
type Story = StoryObj<typeof Demo>;

export const Update: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByRole("textbox", { name: /New balance/ }), "3400");
    await userEvent.click(canvas.getByRole("button", { name: "Update" }));
    await expect(await canvas.findByText("Updated £3,400")).toBeDefined();
  },
};

export const UpdateDark: Story = { ...Update, globals: { theme: "dark" } };

export const Calculated: Story = {
  args: { accountId: mortgage },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Calculated")).toBeDefined();
    await userEvent.click(canvas.getByRole("button", { name: "Keep this figure" }));
    await expect(await canvas.findByText("Calculated £186,000")).toBeDefined();
  },
};

export const CalculatedDark: Story = { ...Calculated, globals: { theme: "dark" } };

export const SaveFailed: Story = {
  args: { onSave: fn(async () => false) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "No change" }));
    await expect(
      await canvas.findByText("We could not save this balance. Nothing has changed. Try again."),
    ).toBeDefined();
  },
};

export const SaveFailedDark: Story = { ...SaveFailed, globals: { theme: "dark" } };

/** The colours a person sees: background, border and ink. */
const look = (el: HTMLElement) => {
  const style = getComputedStyle(el);
  return {
    background: style.backgroundColor,
    border: style.borderTopColor,
    borderStyle: style.borderTopStyle,
    color: style.color,
  };
};

/**
 * Hovers and focuses the button. Synthetic pointer events do not set :hover, so the play also
 * sets the attributes Panda's hover and focus conditions read (`data-hover`, `data-focus`,
 * `data-focus-visible`), as Card's glass hover story does.
 */
const hoverAndFocus = async (el: HTMLElement) => {
  await userEvent.hover(el);
  el.focus();
  el.setAttribute("data-hover", "");
  el.setAttribute("data-focus", "");
  el.setAttribute("data-focus-visible", "");
};

/** The colour a token paints, read from a probe in the story's own theme scope. */
const fillOf = (scope: HTMLElement, className: string) => {
  const probe = document.createElement("div");
  probe.className = className;
  scope.append(probe);
  const value = getComputedStyle(probe).backgroundColor;
  probe.remove();
  return value;
};

/**
 * Waits until the element has no running transitions. Button eases its background and border,
 * so a colour read straight after a state change can be a midway value.
 */
const settled = async (el: HTMLElement) => {
  await waitFor(() => expect(el.getAnimations()).toHaveLength(0));
};

const leave = async (el: HTMLElement) => {
  await userEvent.unhover(el);
  el.blur();
  for (const attr of ["data-hover", "data-focus", "data-focus-visible"]) {
    el.removeAttribute(attr);
  }
};

/**
 * A disabled Update is dashed and grey and looks the same on hover and focus, so it cannot pass
 * for an available button (A10). Once a figure is typed it is enabled, and its hover does change:
 * the border moves to primary and the fill to primary.subtleHover, as No change's does.
 */
export const DisabledAndEnabled: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const update = canvas.getByRole<HTMLButtonElement>("button", { name: "Update" });
    await expect(update.disabled).toBe(true);
    await expect(update.getAttribute("data-variant")).toBe("outline");
    await settled(update);
    const resting = look(update);
    await expect(resting.borderStyle).toBe("dashed");
    await hoverAndFocus(update);
    await expect(document.activeElement).not.toBe(update);
    await expect(look(update)).toEqual(resting);
    await leave(update);

    await userEvent.type(canvas.getByRole("textbox", { name: /New balance/ }), "3400");
    await expect(update.disabled).toBe(false);
    await expect(update.getAttribute("data-variant")).toBe("outline");
    // Enabling eases the border from grey to its resting colour; read it once that has finished.
    await settled(update);
    const enabled = look(update);
    await expect(enabled.borderStyle).toBe("solid");
    await hoverAndFocus(update);
    const hoverFill = fillOf(canvasElement, css({ bg: "primary.subtleHover" }));
    // The border and fill ease in (Button's transition), so wait for them to change.
    await waitFor(() => expect(look(update).border).not.toBe(enabled.border));
    await waitFor(() => expect(look(update).background).toBe(hoverFill));
    await leave(update);

    const noChange = canvas.getByRole("button", { name: "No change" });
    await settled(noChange);
    const noChangeRest = look(noChange);
    await hoverAndFocus(noChange);
    await waitFor(() => expect(look(noChange).background).toBe(hoverFill));
    await waitFor(() => expect(look(noChange).border).not.toBe(noChangeRest.border));
    await leave(noChange);
  },
};

export const DisabledAndEnabledDark: Story = {
  ...DisabledAndEnabled,
  globals: { theme: "dark" },
};

/** Hovers the button, setting `data-hover` as well, since synthetic pointer events do not set :hover. */
const hover = async (el: HTMLElement) => {
  await userEvent.hover(el);
  el.setAttribute("data-hover", "");
};

const unhover = async (el: HTMLElement) => {
  await userEvent.unhover(el);
  el.removeAttribute("data-hover");
};

/** Longer than Button's transform transition (durations.fast, 120ms), so the hover has settled. */
const settle = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 300);
  });

/**
 * Flump's Pause motion (`data-motion="reduce"` on <html>) stops the enabled Update button's 2px
 * hover lift; without it the lift comes back. The lift sits under the device's motion-allowed
 * condition, so the play first asserts the runner does not ask for reduced motion: if it ever did,
 * the play fails here instead of passing without checking the lift. `data-motion` is always
 * removed at the end, so it cannot leak into other stories.
 */
export const PauseMotion: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const root = document.documentElement;
    await expect(window.matchMedia("(prefers-reduced-motion: reduce)").matches).toBe(false);
    await userEvent.type(canvas.getByRole("textbox", { name: /New balance/ }), "3400");
    const update = canvas.getByRole<HTMLButtonElement>("button", { name: "Update" });
    await expect(update.disabled).toBe(false);
    try {
      root.dataset.motion = "reduce";
      await hover(update);
      await settle();
      await expect(getComputedStyle(update).transform).toBe("none");
      await unhover(update);

      delete root.dataset.motion;
      await hover(update);
      await waitFor(() =>
        expect(getComputedStyle(update).transform).toBe("matrix(1, 0, 0, 1, 0, -2)"),
      );
      await expect(getComputedStyle(update).transform).not.toBe("none");
      await unhover(update);
    } finally {
      delete root.dataset.motion;
    }
  },
};

export const PauseMotionDark: Story = { ...PauseMotion, globals: { theme: "dark" } };
