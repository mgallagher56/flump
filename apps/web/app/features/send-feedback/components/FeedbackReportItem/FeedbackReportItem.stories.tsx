import type { FeedbackReportDto } from "@flump/api-contract";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { inboxList } from "../FeedbackInbox/FeedbackInbox.styles";
import { FeedbackReportItem } from "./FeedbackReportItem";

const REPORT: FeedbackReportDto = {
  id: "00000000-0000-4000-8000-000000000001",
  kind: "bug",
  message: "The budget page does not load on my phone.\nIt keeps spinning after I sign in.",
  source: "app.budget",
  appVersion: "1.4.0",
  platform: "web",
  status: "new",
  githubIssueUrl: null,
  trelloCardUrl: null,
  senderEmail: "sam.patel@example.com",
  createdAt: "2026-12-11T09:00:00.000Z",
  updatedAt: "2026-12-11T09:00:00.000Z",
};

const meta: Meta<typeof FeedbackReportItem> = {
  title: "3. Patterns/Send feedback/FeedbackReportItem",
  component: FeedbackReportItem,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <ul className={inboxList()}>
        <Story />
      </ul>
    ),
  ],
  args: { report: REPORT },
};

export default meta;
type Story = StoryObj<typeof FeedbackReportItem>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // Off until the owner writes a public summary: aria-disabled, so it stays focusable with its hint.
    await expect(canvas.getByRole("button", { name: /^Make GitHub issue/ })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await userEvent.type(canvas.getByLabelText(/GitHub issue link/), "https://example.com");
    await expect(
      canvas.getByRole("combobox", { name: "Status for “Something is not working”, 11 Dec 2026" }),
    ).toBeInTheDocument();
    await expect(
      canvas.getByRole("button", { name: "Delete for “Something is not working”, 11 Dec 2026" }),
    ).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: /^Save/ }));
    await expect(
      canvas.getByText("Enter a link like https://github.com/owner/repo/issues/12"),
    ).toBeInTheDocument();
  },
};

/** The owner has written a public summary: Make GitHub issue opens a new issue from it alone. */
export const WithSummary: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(
      canvas.getByRole("textbox", { name: /^Public summary/ }),
      "Budget page keeps loading after sign-in on mobile web",
    );
    const link = canvas.getByRole("link", { name: /Make GitHub issue/ });
    await expect(link).toHaveAttribute("target", "_blank");
    const href = decodeURIComponent((link.getAttribute("href") ?? "").replaceAll("+", " "));
    await expect(href).not.toContain("spinning");
    await expect(href).not.toContain("sam.patel");
    await expect(href).not.toContain("example.com");
    await expect(href).not.toContain("The budget page does not load");
  },
};

export const Linked: Story = {
  args: {
    report: {
      ...REPORT,
      status: "accepted",
      githubIssueUrl: "https://github.com/mgallagher56/flump/issues/12",
      trelloCardUrl: "https://trello.com/c/AbCd1234",
      senderEmail: null,
      platform: "ios",
    },
  },
};

export const Dark: Story = { globals: { theme: "dark" } };
