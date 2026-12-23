import { FEEDBACK } from "@flump/copy/feedback";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { SendFeedbackForm } from "./SendFeedbackForm";

const kindSelect = () => screen.getByLabelText<HTMLSelectElement>("What is it about?");
const messageBox = () => screen.getByLabelText<HTMLTextAreaElement>("Your message");
const theForm = () => {
  const form = kindSelect().form;
  if (!form) {
    throw new Error("the fields are not in a form");
  }
  return form;
};

describe("<SendFeedbackForm />", () => {
  it("offers bug, problem and idea, and asks people to leave out account numbers and amounts", () => {
    render(<SendFeedbackForm status="editing" onClose={vi.fn()} onSubmit={vi.fn()} />);
    expect([...kindSelect().options].map((o) => [o.value, o.textContent])).toEqual([
      ["", "Choose one"],
      ["bug", "Something is not working"],
      ["problem", "Something is hard to use"],
      ["idea", "An idea"],
    ]);
    expect(screen.getByText(`${FEEDBACK.privacyHint} ${FEEDBACK.smallPrintWeb}`).id).toBe(
      messageBox().getAttribute("aria-describedby"),
    );
    expect(messageBox().maxLength).toBe(4000);
  });

  it("asks for a kind and a message before sending anything", () => {
    const onSubmit = vi.fn();
    render(<SendFeedbackForm status="editing" onClose={vi.fn()} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole("button", { name: "Send feedback" }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText("Choose what it is about")).toBeDefined();
    expect(screen.getByText("Write your message")).toBeDefined();
    // A message of spaces only is still empty.
    fireEvent.change(kindSelect(), { target: { value: "idea" } });
    fireEvent.change(messageBox(), { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "Send feedback" }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.queryByText("Choose what it is about")).toBeNull();
  });

  it("sends the kind and the trimmed message", () => {
    const onSubmit = vi.fn();
    render(<SendFeedbackForm status="editing" onClose={vi.fn()} onSubmit={onSubmit} />);
    fireEvent.change(kindSelect(), { target: { value: "problem" } });
    fireEvent.change(messageBox(), { target: { value: "  Hard to find the budget  " } });
    fireEvent.click(screen.getByRole("button", { name: "Send feedback" }));
    expect(onSubmit).toHaveBeenCalledWith({ kind: "problem", message: "Hard to find the budget" });
  });

  it("locks the form while sending, the send button staying focusable", () => {
    render(<SendFeedbackForm status="sending" onClose={vi.fn()} onSubmit={vi.fn()} />);
    const send = screen.getByRole<HTMLButtonElement>("button", { name: "Sending…" });
    expect(send.disabled).toBe(false);
    expect(send.getAttribute("aria-disabled")).toBe("true");
    expect(send.getAttribute("aria-busy")).toBe("true");
    expect(messageBox().disabled).toBe(true);
    expect(kindSelect().disabled).toBe(true);
  });

  it("does not send again while sending", () => {
    const onSubmit = vi.fn();
    const { rerender } = render(
      <SendFeedbackForm status="editing" onClose={vi.fn()} onSubmit={onSubmit} />,
    );
    fireEvent.change(kindSelect(), { target: { value: "idea" } });
    fireEvent.change(messageBox(), { target: { value: "A note" } });
    rerender(<SendFeedbackForm status="sending" onClose={vi.fn()} onSubmit={onSubmit} />);
    fireEvent.submit(theForm());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("moves focus to the first field with an error", () => {
    render(<SendFeedbackForm status="editing" onClose={vi.fn()} onSubmit={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Send feedback" }));
    expect(document.activeElement).toBe(kindSelect());
    // With a kind chosen, the empty message is the first error.
    fireEvent.change(kindSelect(), { target: { value: "bug" } });
    fireEvent.click(screen.getByRole("button", { name: "Send feedback" }));
    expect(document.activeElement).toBe(messageBox());
  });

  it("keeps focus on the send button when sending starts, not on a field being locked", () => {
    const onSubmit = vi.fn();
    const { rerender } = render(
      <SendFeedbackForm status="editing" onClose={vi.fn()} onSubmit={onSubmit} />,
    );
    fireEvent.change(kindSelect(), { target: { value: "idea" } });
    fireEvent.change(messageBox(), { target: { value: "A note" } });
    kindSelect().focus();
    fireEvent.submit(theForm());
    expect(onSubmit).toHaveBeenCalledTimes(1);
    rerender(<SendFeedbackForm status="sending" onClose={vi.fn()} onSubmit={onSubmit} />);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Sending…" }));
  });

  it("shows why a send failed and keeps what was typed", () => {
    const { rerender } = render(
      <SendFeedbackForm status="editing" onClose={vi.fn()} onSubmit={vi.fn()} />,
    );
    fireEvent.change(messageBox(), { target: { value: "My note" } });
    rerender(
      <SendFeedbackForm
        error="You have tried this a few times in a short while."
        status="failed"
        onClose={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );
    expect(screen.getByText("You have tried this a few times in a short while.")).toBeDefined();
    expect(messageBox().value).toBe("My note");
  });

  it("confirms a sent note, moves focus to Close, and closes from there", () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <SendFeedbackForm status="sending" onClose={onClose} onSubmit={vi.fn()} />,
    );
    rerender(<SendFeedbackForm status="sent" onClose={onClose} onSubmit={vi.fn()} />);
    expect(screen.getByRole("status").textContent).toBe(FEEDBACK.sent);
    const close = screen.getByRole("button", { name: "Close", description: FEEDBACK.sent });
    expect(document.activeElement).toBe(close);
    expect(screen.queryByLabelText("Your message")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
