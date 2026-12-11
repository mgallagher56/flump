import type { FeedbackReportDto } from "@flump/api-contract";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { FeedbackInbox } from "./FeedbackInbox";

vi.mock("react-router", () => ({
  useFetcher: () => ({ state: "idle", data: undefined, submit: vi.fn() }),
}));

const report = (
  n: number,
  status: FeedbackReportDto["status"],
  message: string,
): FeedbackReportDto => ({
  id: `00000000-0000-4000-8000-00000000000${n}`,
  kind: "idea",
  message,
  source: "app",
  appVersion: "dev",
  platform: "web",
  status,
  githubIssueUrl: null,
  trelloCardUrl: null,
  senderEmail: null,
  createdAt: "2026-12-11T09:00:00.000Z",
  updatedAt: "2026-12-11T09:00:00.000Z",
});

const REPORTS = [
  report(1, "new", "First new note"),
  report(2, "accepted", "An accepted note"),
  report(3, "new", "Second new note"),
];

const messages = () =>
  within(screen.getByRole("list"))
    .getAllByRole("listitem")
    .map((item) => item.querySelector("p:nth-of-type(2)")?.textContent);

describe("<FeedbackInbox />", () => {
  it("opens on new notes, in the order the API sent them (newest first)", () => {
    render(<FeedbackInbox reports={REPORTS} />);
    expect(screen.getByLabelText<HTMLSelectElement>("Show").value).toBe("new");
    expect(messages()).toEqual(["First new note", "Second new note"]);
  });

  it("filters by each status, and All shows everything", () => {
    render(<FeedbackInbox reports={REPORTS} />);
    fireEvent.change(screen.getByLabelText("Show"), { target: { value: "accepted" } });
    expect(messages()).toEqual(["An accepted note"]);
    fireEvent.change(screen.getByLabelText("Show"), { target: { value: "all" } });
    expect(messages()).toEqual(["First new note", "An accepted note", "Second new note"]);
  });

  it("says when nothing has that status, and when there is no feedback at all", () => {
    const { unmount } = render(<FeedbackInbox reports={REPORTS} />);
    fireEvent.change(screen.getByLabelText("Show"), { target: { value: "dismissed" } });
    expect(screen.getByText("No feedback marked dismissed.")).toBeDefined();
    expect(screen.queryByRole("list")).toBeNull();
    unmount();
    render(<FeedbackInbox reports={[]} />);
    expect(screen.getByText("No feedback yet.")).toBeDefined();
  });
});
