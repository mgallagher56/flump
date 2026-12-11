import type { FeedbackReportDto } from "@flump/api-contract";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { Mock } from "vite-plus/test";
import {
  DELETE_DESCRIPTION,
  DELETE_ERROR,
  FEEDBACK_INBOX_ACTION,
  FeedbackReportItem,
  GITHUB_LINK_ERROR,
  LINKS_SAVE_ERROR,
  PUBLIC_SUMMARY_HINT,
  STATUS_SAVE_ERROR,
  TRELLO_LINK_ERROR,
} from "./FeedbackReportItem";

// Each change has its own fetcher, keyed `feedback-<change>-<id>`: data and state are set per change.
interface PerChange<T> {
  status?: T;
  links?: T;
  delete?: T;
}
const router = vi.hoisted(() => {
  const data: PerChange<unknown> = {};
  const state: PerChange<string> = {};
  return { submit: vi.fn<(...args: Array<unknown>) => void>(), data, state };
});

const changeOf = (key: string): keyof PerChange<unknown> => {
  const change = key.split("-")[1];
  if (change === "status" || change === "links" || change === "delete") {
    return change;
  }
  throw new Error(`unexpected fetcher key ${key}`);
};

vi.mock("react-router", () => ({
  useFetcher: ({ key }: { key: string }) => ({
    state: router.state[changeOf(key)] ?? "idle",
    data: router.data[changeOf(key)],
    submit: router.submit,
  }),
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

/** Make GitHub issue while it is an aria-disabled button (no summary yet). */
const issueButton = () => screen.getByRole("button", { name: /^Make GitHub issue/ });
const isOff = (button: HTMLElement) => button.getAttribute("aria-disabled") === "true";

describe("<FeedbackReportItem />", () => {
  let submit: Mock<(...args: Array<unknown>) => void>;
  beforeEach(() => {
    submit = vi.fn<(...args: Array<unknown>) => void>();
    router.submit = submit;
    router.data = {};
    router.state = {};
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

  it("names every control with the note's kind and date, as each row has the same controls", () => {
    renderItem();
    const note = "Bug note, 11 Dec 2026";
    expect(screen.getByRole("combobox", { name: `Status ${note}` })).toBeDefined();
    expect(screen.getByRole("textbox", { name: `GitHub issue link ${note}` })).toBeDefined();
    expect(screen.getByRole("textbox", { name: `Trello card link ${note}` })).toBeDefined();
    expect(screen.getByRole("button", { name: `Save status ${note}` })).toBeDefined();
    expect(screen.getByRole("button", { name: `Save links ${note}` })).toBeDefined();
    expect(screen.getByRole("button", { name: `Delete ${note}` })).toBeDefined();
    expect(screen.getByRole("textbox", { name: `Public summary ${note}` })).toBeDefined();
    expect(screen.getByRole("button", { name: `Make GitHub issue ${note}` })).toBeDefined();
    fireEvent.change(screen.getByRole("textbox", { name: /^Public summary/ }), {
      target: { value: "Budget page fails to load" },
    });
    expect(
      screen.getByRole("link", { name: `Make GitHub issue ${note} (opens in a new tab)` }),
    ).toBeDefined();
  });

  it("gives two notes' controls different names", () => {
    render(
      <ul>
        <FeedbackReportItem report={REPORT} />
        <FeedbackReportItem
          report={{
            ...REPORT,
            id: "00000000-0000-4000-8000-000000000002",
            kind: "idea",
            createdAt: "2026-12-10T09:00:00.000Z",
          }}
        />
      </ul>,
    );
    expect(screen.getByRole("button", { name: "Delete Bug note, 11 Dec 2026" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Delete Idea note, 10 Dec 2026" })).toBeDefined();
    expect(screen.getAllByRole("combobox", { name: /^Status / })).toHaveLength(2);
  });

  it("sends the status only when Save status is pressed, with the version it read", () => {
    renderItem();
    const select = screen.getByRole("combobox", { name: /^Status/ });
    // Arrow keys on a closed select fire a change for each option passed: none is sent.
    fireEvent.change(select, { target: { value: "accepted" } });
    fireEvent.change(select, { target: { value: "dismissed" } });
    expect(submit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /^Save status/ }));
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit).toHaveBeenCalledWith(
      { intent: "status", id: REPORT.id, version: REPORT.updatedAt, status: "dismissed" },
      { method: "POST", action: FEEDBACK_INBOX_ACTION },
    );
  });

  it("does not send the status it already has", () => {
    renderItem({ ...REPORT, status: "accepted" });
    fireEvent.change(screen.getByRole("combobox", { name: /^Status/ }), {
      target: { value: "accepted" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Save status/ }));
    expect(submit).not.toHaveBeenCalled();
  });

  it("sends nothing while the links are saving, as both send the same version", () => {
    router.state = { links: "submitting" };
    renderItem();
    fireEvent.change(screen.getByRole("combobox", { name: /^Status/ }), {
      target: { value: "accepted" },
    });
    const save = screen.getByRole<HTMLButtonElement>("button", { name: /^Save status/ });
    expect(save.disabled).toBe(true);
    const form = save.form;
    if (!form) {
      throw new Error("Save status is not in a form");
    }
    fireEvent.submit(form);
    expect(submit).not.toHaveBeenCalled();
  });

  it("shows the saved status again when the inbox reloads", () => {
    const { rerender } = renderItem();
    const select = screen.getByRole<HTMLSelectElement>("combobox", { name: /^Status/ });
    fireEvent.change(select, { target: { value: "dismissed" } });
    rerender(
      <ul>
        <FeedbackReportItem report={{ ...REPORT, status: "accepted" }} />
      </ul>,
    );
    expect(select.value).toBe("accepted");
  });

  it("shows the note as sent beside an empty public summary, labelled for reference", () => {
    renderItem();
    expect(
      screen.getByRole("region", { name: "Note as sent Bug note, 11 Dec 2026" }),
    ).toBeDefined();
    expect(screen.getByText("Note as sent")).toBeDefined();
    const summary = screen.getByRole<HTMLTextAreaElement>("textbox", { name: /^Public summary/ });
    expect(summary.value).toBe("");
    expect(summary.getAttribute("aria-describedby")).toBe(`feedback-${REPORT.id}-summary-hint`);
    expect(screen.getByText(PUBLIC_SUMMARY_HINT)).toBeDefined();
  });

  it("keeps Make GitHub issue off until a summary is written, and off again when it is cleared", () => {
    renderItem();
    expect(isOff(issueButton())).toBe(true);
    expect(screen.queryByRole("link", { name: /Make GitHub issue/ })).toBeNull();
    // Still focusable and described by the hint, so keyboard users can reach it.
    const off = issueButton();
    expect(off.hasAttribute("disabled")).toBe(false);
    expect(off.getAttribute("aria-describedby")).toBe(`feedback-${REPORT.id}-summary-hint`);
    off.focus();
    expect(document.activeElement).toBe(off);
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    fireEvent.click(off);
    expect(open).not.toHaveBeenCalled();
    open.mockRestore();
    const summary = screen.getByRole("textbox", { name: /^Public summary/ });
    // Spaces alone are not a summary.
    fireEvent.change(summary, { target: { value: "   " } });
    expect(isOff(issueButton())).toBe(true);
    fireEvent.change(summary, { target: { value: "Budget page fails to load" } });
    expect(screen.getByRole("link", { name: /Make GitHub issue/ })).toBeDefined();
    fireEvent.change(summary, { target: { value: "" } });
    expect(isOff(issueButton())).toBe(true);
  });

  it("builds the GitHub issue from the kind and summary only: never the sender or their words", () => {
    renderItem();
    fireEvent.change(screen.getByRole("textbox", { name: /^Public summary/ }), {
      target: { value: " Budget page fails to load\nSeen on web. " },
    });
    const link = screen.getByRole("link", { name: /Make GitHub issue/ });
    const href = link.getAttribute("href") ?? "";
    expect(href.startsWith("https://github.com/mgallagher56/flump/issues/new?")).toBe(true);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    const params = new URL(href).searchParams;
    expect(params.get("title")).toBe("Bug: Budget page fails to load");
    expect(params.get("body")).toBe("Budget page fails to load\nSeen on web.");
    // No identity.
    expect(href).not.toContain("sam");
    expect(href).not.toContain("example.com");
    // None of the note's own text.
    const decoded = decodeURIComponent(href.replaceAll("+", " "));
    for (const words of [REPORT.message, "The budget page does not load", "It spins."]) {
      expect(decoded).not.toContain(words);
    }
  });

  it("refuses links that are not a GitHub issue or a Trello card", () => {
    renderItem();
    fireEvent.change(screen.getByLabelText(/GitHub issue link/), {
      target: { value: "https://github.com/mgallagher56/flump/pull/3" },
    });
    fireEvent.change(screen.getByLabelText(/Trello card link/), {
      target: { value: "https://trello.com/b/abc" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Save links/ }));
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
    fireEvent.click(screen.getByRole("button", { name: /^Save links/ }));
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
    router.data = { links: { success: false, error: "We did not save this because it changed." } };
    renderItem();
    expect(screen.getByText("We did not save this because it changed.")).toBeDefined();
  });

  it("says which change did not happen when no reason came back", () => {
    router.data = { status: { success: false }, links: { success: false } };
    renderItem();
    expect(screen.getByText(STATUS_SAVE_ERROR)).toBeDefined();
    expect(screen.getByText(LINKS_SAVE_ERROR)).toBeDefined();
    expect(screen.queryByText(DELETE_ERROR)).toBeNull();
  });

  it("asks before deleting, then deletes that note", async () => {
    vi.useFakeTimers();
    try {
      renderItem();
      fireEvent.click(screen.getByRole("button", { name: /^Delete/ }));
      expect(submit).not.toHaveBeenCalled();
      expect(screen.getByRole("alertdialog", { name: "Delete this feedback?" })).toBeDefined();
      expect(screen.getByText(DELETE_DESCRIPTION)).toBeDefined();
      expect(DELETE_DESCRIPTION).toContain("deleted 12 months after they are sent");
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
