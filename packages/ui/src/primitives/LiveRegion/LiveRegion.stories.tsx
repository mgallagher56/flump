import type { Meta, StoryObj } from "@storybook/react";
import { expect, waitFor, within } from "@storybook/test";
import { useEffect, useState } from "react";
import type { ComponentProps } from "react";
import { LiveRegion } from "./LiveRegion";

// The first populated message is a silent baseline, so stories mount with a baseline message and
// then change it, which is the one that gets announced. One timer, then the region's debounce: a
// longer chain of timers most likely ran past the wait while the test runner throttled timers in a
// page it was not showing (Polite in the dark shard of PR 991: still empty after 1s, against 160ms).
const UpdatingRegion = ({ message, ...rest }: ComponentProps<typeof LiveRegion>) => {
  const [current, setCurrent] = useState("Calculating…");
  useEffect(() => {
    const change = setTimeout(() => setCurrent(message), 100);
    return () => clearTimeout(change);
  }, [message]);
  return <LiveRegion {...rest} message={current} />;
};

const meta: Meta<typeof LiveRegion> = {
  title: "2. Primitives/LiveRegion",
  component: LiveRegion,
  parameters: { layout: "centered" },
  args: { message: "Debt-free by March 2031", debounceMs: 50 },
  render: (args) => <UpdatingRegion {...args} />,
};

export default meta;
type Story = StoryObj<typeof LiveRegion>;

// Timers in a page the runner is not showing can run late, so the wait allows for that; what each
// story asserts is unchanged.
const ANNOUNCED = { timeout: 5000 };

export const Polite: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(
      () => expect(canvas.getByRole("status")).toHaveTextContent("Debt-free by March 2031"),
      ANNOUNCED,
    );
  },
};

export const Assertive: Story = {
  args: { politeness: "assertive", message: "Could not save" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(
      () => expect(canvas.getByRole("alert")).toHaveTextContent("Could not save"),
      ANNOUNCED,
    );
  },
};

export const Hidden: Story = {
  args: { visuallyHidden: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const region = canvas.getByRole("status");
    // Still exposed to assistive tech and updated, but not visible on screen.
    await waitFor(() => expect(region).toHaveTextContent("Debt-free by March 2031"), ANNOUNCED);
    await expect(region).not.toHaveAttribute("aria-hidden");
    const { width, height } = region.getBoundingClientRect();
    await expect(width <= 1 && height <= 1).toBe(true);
  },
};

export const Dark: Story = {
  ...Polite,
  globals: { theme: "dark" },
};
