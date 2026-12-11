import type { FeedbackReportDto } from "@flump/api-contract";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { Mock } from "vite-plus/test";
import {
  FEEDBACK_INBOX_ACTION,
  FeedbackReportItem,
  GITHUB_LINK_ERROR,
  TRELLO_LINK_ERROR,
} from "./FeedbackReportItem";

const router = vi.hoisted(() => ({
  submit: (() => {}) as (...args: Array<unknown>) => void,
  data: undefined as unknown,
}));

vi.mock("react-router", () => ({
  useFetcher: () => ({ state: "idle", data: router.data, submit: router.submit }),
}));

const REPORT: FeedbackReportDto = {
  id: "00000000-0000-4000-8000-000000000001",
  kind: "bug",
  message: "The budget page does not load\nIt spins.",
  source: "app.budget",
  appVersion: "1.4.0",
  platform: "web",
  status: "new",
  githubIssueUrl: null,
  trelloCardUrl: null,
  senderEmail: "sam@example.com",
  createdAt: "2026-12-11T09:00:00.000Z",
  updatedAt: "2026-12-11T10:00:00.000Z",
};

const renderItem = (report: FeedbackReportDto = REPORT) =>
  render(
    <ul>
      <FeedbackReportItem report={report} />
    </ul>,
  );

describe("<FeedbackReportItem />", () => {
  let submit: Mock<(...args: Array<unknown>) => void>;
  beforeEach(() => {
    submit = vi.fn<(...args: Array<unknown>) => void>();
    router.submit = submit;
    router.data = undefined;
  });

  it("shows the kind, date, source, platform, version, sender and the message as typed", () => {
    renderItem();
    expect(screen.getByText("Bug")).toBeDefined();
    expect(screen.getByText("11 Dec 2026 · app.budget · Web 1.4.0")).toBeDefined();
    expect(screen.getByText("sam@example.com")).toBeDefined();
    expect(screen.getByText(/The budget page does not load/).textContent).toBe(REPORT.message);
  });

  it("says when there is no email on record", () => {
    renderItem({ ...REPORT, senderEmail: null });
    expect(screen.getByText("No email on record")).toBeDefined();
  });

  it("sets the status with the version it read", () => {
    renderItem();
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "accepted" } });
    expect(submit).toHaveBeenCalledWith(
      { intent: "status", id: REPORT.id, version: REPORT.updatedAt, status: "accepted" },
      { method: "POST", action: FEEDBACK_INBOX_ACTION },
    );
  });

  it("does not send the status it already has", () => {
    renderItem({ ...REPORT, status: "accepted" });
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "accepted" } });
    expect(submit).not.toHaveBeenCalled();
  });

  it("opens a prefilled GitHub issue in a new tab without the sender's email", () => {
    renderItem();
    const link = screen.getByRole("link", { name: /Make GitHub issue/ });
    const href = link.getAttribute("href") ?? "";
    expect(href.startsWith("https://github.com/mgallagher56/flump/issues/new?")).toBe(true);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(href).not.toContain("sam");
    expect(href).not.toContain("example.com");
    expect(new URL(href).searchParams.get("body")).toBe(REPORT.message);
  });

  it("refuses links that are not a GitHub issue or a Trello card", () => {
    renderItem();
    fireEvent.change(screen.getByLabelText(/GitHub issue link/), {
      target: { value: "https://github.com/mgallagher56/flump/pull/3" },
    });
    fireEvent.change(screen.getByLabelText(/Trello card link/), {
      target: { value: "https://trello.com/b/abc" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save links" }));
    expect(screen.getByText(GITHUB_LINK_ERROR)).toBeDefined();
    expect(screen.getByText(TRELLO_LINK_ERROR)).toBeDefined();
    expect(submit).not.toHaveBeenCalled();
  });

  it("saves the links with the version it read; an empty field clears its link", () => {
    renderItem({ ...REPORT, trelloCardUrl: "https://trello.com/c/AbCd1234" });
    fireEvent.change(screen.getByLabelText(/GitHub issue link/), {
      target: { value: " https://github.com/mgallagher56/flump/issues/12 " },
    });
    fireEvent.change(screen.getByLabelText(/Trello card link/), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save links" }));
    expect(submit).toHaveBeenCalledWith(
      {
        intent: "links",
        id: REPORT.id,
        version: REPORT.updatedAt,
        githubIssueUrl: "https://github.com/mgallagher56/flump/issues/12",
        trelloCardUrl: "",
      },
      { method: "POST", action: FEEDBACK_INBOX_ACTION },
    );
  });

  it("shows why a change was refused", () => {
    router.data = { success: false, error: "We did not save this because it was changed." };
    renderItem();
    expect(screen.getByText("We did not save this because it was changed.")).toBeDefined();
  });

  it("asks before deleting, then deletes that note", async () => {
    vi.useFakeTimers();
    try {
      renderItem();
      fireEvent.click(screen.getByRole("button", { name: "Delete" }));
      expect(submit).not.toHaveBeenCalled();
      expect(screen.getByRole("alertdialog", { name: "Delete this feedback?" })).toBeDefined();
      // The confirm button arms after a short delay so a double press cannot confirm.
      await act(async () => {
        vi.advanceTimersByTime(500);
      });
      fireEvent.click(screen.getByTestId(`delete-feedback-${REPORT.id}-confirm`));
      await act(async () => {});
      expect(submit).toHaveBeenCalledWith(
        { intent: "delete", id: REPORT.id },
        { method: "POST", action: FEEDBACK_INBOX_ACTION },
      );
    } finally {
      vi.useRealTimers();
    }
  });
});
