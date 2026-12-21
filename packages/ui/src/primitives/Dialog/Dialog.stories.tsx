import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "@storybook/test";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Button } from "../Button/Button";
import { Dialog } from "./Dialog";

/** Portalled content escapes the preview's themed wrapper, so theme the document root too. */
const DarkRoot = ({ children }: { children: ReactNode }) => {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("dark");
    root.setAttribute("data-theme", "dark");
    return () => {
      root.classList.remove("dark");
      root.removeAttribute("data-theme");
    };
  }, []);
  return children;
};

const Demo = (args: Partial<React.ComponentProps<typeof Dialog>>) => {
  const [open, setOpen] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open dialog
      </button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Add liability account"
        description="Only the name and balance are required."
        {...args}
      >
        <input aria-label="Account name" />
      </Dialog>
    </>
  );
};

const meta: Meta<typeof Dialog> = {
  title: "2. Primitives/Dialog",
  component: Dialog,
  parameters: { layout: "centered" },
  render: (args) => <Demo {...args} />,
};

export default meta;
type Story = StoryObj<typeof Dialog>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const dialog = await body.findByRole("dialog", {
      name: "Add liability account",
    });
    await expect(dialog).toHaveAttribute("aria-modal", "true");
  },
};

/** Under md every modal rises from the bottom (STYLE-GUIDE 12.3): full width, rounded at the top. */
export const Phone: Story = {
  globals: { viewport: { value: "mobile1" } },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const dialog = await body.findByRole("dialog", {
      name: "Add liability account",
    });
    // The slide-up starts off-screen; wait for it to finish.
    await waitFor(() => expect(dialog).toBeVisible(), { timeout: 3000 });
    // Under md (768px) the dialog is presented like Sheet: full width, resting on the bottom edge.
    // waitFor lets the slide-up finish before measuring.
    if (window.innerWidth < 768) {
      await waitFor(() => {
        const box = dialog.getBoundingClientRect();
        expect(box.left).toBeLessThanOrEqual(0.5);
        expect(box.width).toBeGreaterThanOrEqual(document.documentElement.clientWidth - 1);
        expect(box.width).toBeLessThanOrEqual(window.innerWidth);
        expect(Math.abs(box.bottom - window.innerHeight)).toBeLessThanOrEqual(1);
      });
    }
  },
};

/** Separate from Default so the a11y check still runs against an open dialog. */
export const EscapeCloses: Story = {
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await body.findByRole("dialog", { name: "Add liability account" });
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
  },
};

export const Large: Story = { args: { size: "lg" } };

export const WithFooter: Story = {
  args: {
    footer: (
      <>
        <Button type="button" variant="outline">
          Cancel
        </Button>
        <Button type="button">Add account</Button>
      </>
    ),
  },
};

export const LongContent: Story = {
  args: {
    title: "Review your 2026 to 2027 tax summary",
    description: "Figures use the 2026 to 2027 UK tax year and are estimates, not advice.",
    children: (
      <ol>
        {Array.from({ length: 30 }, (_, i) => (
          <li key={`line-${i + 1}`}>Payment {i + 1}: £1,234.56 on 1 March 2027</li>
        ))}
      </ol>
    ),
  },
};

export const FocusTrapAndReturn: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await body.findByRole("dialog");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
    const opener = canvas.getByRole("button", { name: "Open dialog" });
    await userEvent.click(opener);
    const dialog = await body.findByRole("dialog");
    for (let i = 0; i < 6; i += 1) {
      await userEvent.tab();
      await expect(dialog.contains(canvasElement.ownerDocument.activeElement)).toBe(true);
    }
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(opener).toHaveFocus());
  },
};

export const Dark: Story = {
  ...Default,
  globals: { theme: "dark" },
  decorators: [
    (Story) => (
      <DarkRoot>
        <Story />
      </DarkRoot>
    ),
  ],
};

/** App redesign 2.9: 24px on all four corners, at every width. */
const cornersPlay =
  (base: Story): Story["play"] =>
  async (ctx) => {
    await base.play?.(ctx);
    const dialog = await within(ctx.canvasElement.ownerDocument.body).findByRole("dialog");
    const style = getComputedStyle(dialog);
    for (const corner of [
      style.borderTopLeftRadius,
      style.borderTopRightRadius,
      style.borderBottomLeftRadius,
      style.borderBottomRightRadius,
    ]) {
      await expect(corner).toBe("24px");
    }
  };

export const CornersLight: Story = { ...Default, play: cornersPlay(Default) };
export const CornersDark: Story = { ...Dark, play: cornersPlay(Dark) };
export const CornersPhone: Story = { ...Phone, play: cornersPlay(Phone) };
