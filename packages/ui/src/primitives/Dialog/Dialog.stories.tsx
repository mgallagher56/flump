import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "@storybook/test";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { domAs } from "../../testing";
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
        {args.children ?? <input aria-label="Account name" />}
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
        <Button type="button" variant="ghost">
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

/** Title and description wrap short of the close button: its focus ring never crosses the words. */
export const LongDescription: Story = {
  args: {
    title: "Mark as paid back to you from the business account",
    description:
      "Record the money you moved from your business account to your own, so what the business owes you goes down by the same amount on the day you choose.",
  },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const dialog = await body.findByRole("dialog");
    await waitFor(() => expect(dialog.getAnimations()).toHaveLength(0), { timeout: 3000 });
    const close = within(dialog).getByRole("button", { name: "Close" });
    // The focus ring: 2px wide, 2px outside the button.
    const ringStart = close.getBoundingClientRect().left - 4;
    // A title that wraps fills its box, so the box shows how far any title can reach.
    const title = within(dialog).getByRole("heading").getBoundingClientRect();
    await expect(title.right).toBeLessThanOrEqual(ringStart);
    const words = document.createRange();
    words.selectNodeContents(within(dialog).getByText(/^Record the money/));
    const lines = [...words.getClientRects()];
    await expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) {
      await expect(line.right).toBeLessThanOrEqual(ringStart);
    }
  },
};

/** A form longer than any screen: Cancel and the main button stay while the rest scrolls. */
export const ActionsStayInView: Story = {
  args: {
    ...LongContent.args,
    children: (
      <ol>
        {Array.from({ length: 120 }, (_, i) => (
          <li key={`line-${i + 1}`}>Payment {i + 1}: £1,234.56 on 1 March 2027</li>
        ))}
      </ol>
    ),
    ...WithFooter.args,
  },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const dialog = await body.findByRole("dialog");
    await waitFor(() => expect(dialog.getAnimations()).toHaveLength(0), { timeout: 3000 });
    const save = within(dialog).getByRole("button", { name: "Add account" });
    const inView = () =>
      save.getBoundingClientRect().bottom <= dialog.getBoundingClientRect().bottom;
    await expect(dialog.scrollHeight).toBeGreaterThan(dialog.clientHeight);
    await expect(inView()).toBe(true);
    dialog.scrollTop = dialog.scrollHeight;
    await waitFor(() => expect(inView()).toBe(true));
  },
};

/** Longer than any screen: the title and the close button stay while the rest scrolls under them. */
export const HeaderStaysInView: Story = {
  args: {
    ...LongContent.args,
    children: (
      <ol>
        {Array.from({ length: 120 }, (_, i) => (
          <li key={`line-${i + 1}`}>Payment {i + 1}: £1,234.56 on 1 March 2027</li>
        ))}
      </ol>
    ),
  },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const dialog = await body.findByRole("dialog");
    await waitFor(() => expect(dialog.getAnimations()).toHaveLength(0), { timeout: 3000 });
    const title = within(dialog).getByRole("heading", { name: /tax summary/ });
    const header = domAs(title.parentElement?.parentElement, HTMLElement);
    const close = within(dialog).getByRole("button", { name: "Close" });
    const top = () => header.getBoundingClientRect().top - dialog.getBoundingClientRect().top;
    // At rest the header starts at the dialog's edge and covers none of the description.
    await expect(Math.abs(top())).toBeLessThanOrEqual(1.5);
    const about = within(dialog)
      .getByText(/are estimates, not advice/)
      .getBoundingClientRect();
    await expect(about.top).toBeGreaterThanOrEqual(header.getBoundingClientRect().bottom - 0.5);
    // Scrolled, the title and the close button stay where they were.
    const before = close.getBoundingClientRect().top;
    dialog.scrollTop = dialog.scrollHeight;
    await expect(dialog.scrollTop).toBeGreaterThan(50);
    await expect(Math.abs(top())).toBeLessThanOrEqual(1.5);
    await expect(Math.abs(close.getBoundingClientRect().top - before)).toBeLessThanOrEqual(0.5);
    dialog.scrollTop = 0;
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

const screenArgs = { size: "screen", title: "All features", description: undefined } as const;

/** The panel's box once it has stopped moving, beside the window's. */
const settledPanel = async (canvasElement: HTMLElement) => {
  const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog");
  await waitFor(() => expect(dialog.getAnimations()).toHaveLength(0), { timeout: 3000 });
  const { width, height } = dialog.getBoundingClientRect();
  const view = canvasElement.ownerDocument.documentElement;
  return { dialog, width, height, view: { width: view.clientWidth, height: view.clientHeight } };
};

/** The one size that covers the page: a choice from everything there is, with square corners. */
export const FullScreen: Story = {
  args: screenArgs,
  play: async ({ canvasElement }) => {
    const { dialog, width, height, view } = await settledPanel(canvasElement);
    await expect(Math.round(width)).toBe(view.width);
    await expect(Math.round(height)).toBe(view.height);
    await expect(getComputedStyle(dialog).borderRadius).toBe("0px");
  },
};
export const FullScreenDark: Story = {
  ...FullScreen,
  render: Dark.render,
};

/** Wider than a laptop, the same dialog is a window of its own. */
export const FullScreenVeryLarge: Story = {
  args: screenArgs,
  globals: { viewport: { value: "veryLarge" } },
  parameters: {
    viewport: {
      options: {
        veryLarge: { name: "Very large", styles: { width: "1920px", height: "1080px" } },
      },
    },
  },
  play: async ({ canvasElement }) => {
    const { dialog, width, height, view } = await settledPanel(canvasElement);
    await expect(view.width).toBe(1920);
    await expect(Math.round(width)).toBe(1120);
    await expect(height).toBeLessThan(view.height * 0.86);
    await expect(getComputedStyle(dialog).borderRadius).toBe("24px");
  },
};
