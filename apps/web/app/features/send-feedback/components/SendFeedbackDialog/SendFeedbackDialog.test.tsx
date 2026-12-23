import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { Mock } from "vite-plus/test";
import { SEND_FEEDBACK_ACTION, SendFeedbackDialog } from "./SendFeedbackDialog";

interface FetcherStub {
  state: "idle" | "submitting" | "loading";
  data: unknown;
  submit: (...args: Array<unknown>) => void;
}

interface RouterStub {
  fetcher: FetcherStub;
  pathname: string;
}

const router = vi.hoisted((): RouterStub => ({
  fetcher: { state: "idle", data: undefined, submit: () => {} },
  pathname: "/app/accounts/00000000-0000-4000-8000-000000000001",
}));

/** The draft key a submission carried. */
const keyOf = (fields: unknown): string | undefined =>
  typeof fields === "object" && fields !== null && "key" in fields && typeof fields.key === "string"
    ? fields.key
    : undefined;

vi.mock("react-router", () => ({
  useFetcher: () => router.fetcher,
  useLocation: () => ({ pathname: router.pathname, search: "?amount=1", hash: "" }),
}));

const fill = (kind: string, message: string) => {
  fireEvent.change(screen.getByLabelText("What is it about?"), { target: { value: kind } });
  fireEvent.change(screen.getByLabelText("Your message"), { target: { value: message } });
};
const send = () => fireEvent.click(screen.getByRole("button", { name: "Send feedback" }));

describe("<SendFeedbackDialog />", () => {
  let submit: Mock<(...args: Array<unknown>) => void>;
  beforeEach(() => {
    submit = vi.fn<(...args: Array<unknown>) => void>();
    router.fetcher = { state: "idle", data: undefined, submit };
  });

  it("renders nothing while closed", () => {
    render(<SendFeedbackDialog open={false} onClose={vi.fn()} />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("posts the kind, message, page key (no id, no query) and a draft key to the resource route", () => {
    render(<SendFeedbackDialog open onClose={vi.fn()} />);
    expect(screen.getByRole("dialog", { name: "Send feedback" })).toBeDefined();
    fill("bug", "The account page is blank");
    send();
    expect(submit).toHaveBeenCalledTimes(1);
    const [fields, options] = submit.mock.calls[0] ?? [];
    expect(options).toEqual({ method: "POST", action: SEND_FEEDBACK_ACTION });
    expect(SEND_FEEDBACK_ACTION).toBe("/app/send-feedback");
    // Exactly these four fields: no record id, no query string, nothing from the page.
    expect(fields).toEqual({
      kind: "bug",
      message: "The account page is blank",
      source: "app.accounts.id",
      key: expect.stringMatching(/^[0-9a-f-]{36}$/),
    });
  });

  it("retries the same words with the same key, and new words with a new key", () => {
    const { rerender } = render(<SendFeedbackDialog open onClose={vi.fn()} />);
    fill("idea", "Dark charts");
    send();
    // The send fails.
    router.fetcher = { state: "idle", data: { success: false, error: "Try again." }, submit };
    rerender(<SendFeedbackDialog open onClose={vi.fn()} />);
    expect(screen.getByText("Try again.")).toBeDefined();
    send();
    // The retry fails too (a new answer), then the words change.
    router.fetcher = { state: "idle", data: { success: false, error: "Try again." }, submit };
    rerender(<SendFeedbackDialog open onClose={vi.fn()} />);
    fill("idea", "Dark charts, please");
    send();
    const keys = submit.mock.calls.map((call) => keyOf(call[0]));
    expect(keys).toHaveLength(3);
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(keys[0]).toBe(keys[1]);
    expect(keys[2]).not.toBe(keys[0]);
  });

  it("shows sending, then the confirmation once the route answers", () => {
    const onClose = vi.fn();
    const { rerender } = render(<SendFeedbackDialog open onClose={onClose} />);
    fill("problem", "Hard to find");
    send();
    router.fetcher = { state: "submitting", data: undefined, submit };
    rerender(<SendFeedbackDialog open onClose={onClose} />);
    expect(screen.getByRole("button", { name: "Sending…" })).toBeDefined();
    router.fetcher = { state: "idle", data: { success: true, id: "x" }, submit };
    act(() => {
      rerender(<SendFeedbackDialog open onClose={onClose} />);
    });
    // The title says so, and the line asking for a note goes (fix 16.1).
    expect(screen.getByRole("dialog", { name: "Feedback sent" })).toBeDefined();
    expect(screen.queryByText("Tell us about a bug, a problem or an idea.")).toBeNull();
    expect(screen.getByRole("status").textContent).toMatch(/cannot reply to them all\.$/);
    // The form's own Close button (the dialog's corner button has the same name).
    fireEvent.click(screen.getByText("Close", { selector: "button" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("does not take an earlier answer for this send", () => {
    router.fetcher = { state: "idle", data: { success: true, id: "old" }, submit };
    render(<SendFeedbackDialog open onClose={vi.fn()} />);
    fill("bug", "Again");
    send();
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByRole("button", { name: "Sending…" })).toBeDefined();
  });

  it("starts afresh each time it opens, with a new key for the same words", () => {
    const { rerender } = render(<SendFeedbackDialog open onClose={vi.fn()} />);
    fill("bug", "The same words");
    send();
    router.fetcher = { state: "idle", data: { success: true, id: "x" }, submit };
    rerender(<SendFeedbackDialog open onClose={vi.fn()} />);
    expect(screen.getByRole("dialog", { name: "Feedback sent" })).toBeDefined();
    rerender(<SendFeedbackDialog open={false} onClose={vi.fn()} />);
    rerender(<SendFeedbackDialog open onClose={vi.fn()} />);
    expect(screen.getByRole("dialog", { name: "Send feedback" })).toBeDefined();
    expect(screen.getByLabelText<HTMLTextAreaElement>("Your message").value).toBe("");
    fill("bug", "The same words");
    send();
    const keys = submit.mock.calls.map((call) => keyOf(call[0]));
    expect(keys).toHaveLength(2);
    expect(keys[1]).not.toBe(keys[0]);
  });
});
