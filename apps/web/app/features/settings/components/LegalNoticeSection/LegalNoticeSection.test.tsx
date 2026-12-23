import type { SendLegalNoticesResponse } from "@flump/api-contract";
import { RECENT_LOGIN } from "@flump/copy/conflict";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import type { SignInAgainButtonProps } from "~/components/structure/SignInAgainButton/SignInAgainButton";
import { LegalNoticeSection } from "./LegalNoticeSection";
import type { LegalNoticeSectionProps } from "./LegalNoticeSection";

vi.mock("~/components/structure/SignInAgainButton/SignInAgainButton", () => ({
  SignInAgainButton: ({ returnPath }: SignInAgainButtonProps) => (
    <button type="button">{`Sign in again to ${returnPath}`}</button>
  ),
}));

const dryRun: SendLegalNoticesResponse = {
  document: "terms",
  version: "0.2",
  effectiveFrom: "2026-12-25",
  summary: "The AI connection can propose changes, and you are responsible for those you save.",
  mailConfigured: true,
  dryRun: true,
  pending: 1234,
  sent: 0,
  skipped: 0,
  failed: 0,
  remaining: 1234,
};

const renderSection = (props: Partial<LegalNoticeSectionProps> = {}) => {
  const onCheck = vi.fn();
  const onSend = vi.fn();
  const view = render(
    <LegalNoticeSection
      error={null}
      pending={false}
      result={null}
      onCheck={onCheck}
      onSend={onSend}
      {...props}
    />,
  );
  return { ...view, onCheck, onSend };
};

describe("LegalNoticeSection", () => {
  it("checks the terms by default, or the privacy notice once picked, sending nothing", () => {
    const { onCheck, onSend } = renderSection();
    fireEvent.click(screen.getByRole("button", { name: "Check who gets it" }));
    expect(onCheck).toHaveBeenLastCalledWith("terms");
    fireEvent.click(screen.getByRole("radio", { name: "Privacy notice" }));
    fireEvent.click(screen.getByRole("button", { name: "Check who gets it" }));
    expect(onCheck).toHaveBeenLastCalledWith("privacy");
    expect(onSend).not.toHaveBeenCalled();
    expect(screen.queryByTestId("legal-notice-details")).toBeNull();
  });

  it("shows the check's version, date, change and count, then sends only on confirm", () => {
    const { onSend } = renderSection({ result: dryRun });
    expect(screen.getByTestId("legal-notice-details").textContent).toContain(
      "Version 0.2 applies from 25 December 2026.",
    );
    expect(screen.getByTestId("legal-notice-details").textContent).toContain(
      `What has changed: ${dryRun.summary}`,
    );
    expect(screen.getByTestId("legal-notice-count").textContent).toBe(
      "1,234 people will get this email.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Send to 1,234 people" }));
    expect(onSend).toHaveBeenCalledWith("terms");
  });

  it("closes the confirm step on cancel without sending", () => {
    const { onSend } = renderSection({ result: { ...dryRun, pending: 1, remaining: 1 } });
    expect(screen.getByRole("button", { name: "Send to 1 person" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByTestId("legal-notice-send")).toBeNull();
    expect(onSend).not.toHaveBeenCalled();
  });

  it("offers no send when email is off, the version has no summary, or nobody is left", () => {
    const { rerender } = renderSection({ result: { ...dryRun, mailConfigured: false } });
    expect(screen.getByText(/Email is not set up on the server yet/)).toBeDefined();
    expect(screen.queryByTestId("legal-notice-send")).toBeNull();

    const props = { error: null, pending: false, onCheck: vi.fn(), onSend: vi.fn() };
    rerender(<LegalNoticeSection {...props} result={{ ...dryRun, summary: null }} />);
    expect(screen.getByText(/has no change summary/)).toBeDefined();
    expect(screen.queryByTestId("legal-notice-send")).toBeNull();

    rerender(<LegalNoticeSection {...props} result={{ ...dryRun, pending: 0, remaining: 0 }} />);
    expect(screen.getByTestId("legal-notice-count").textContent).toBe(
      "Everyone has had this email.",
    );
    expect(screen.queryByTestId("legal-notice-send")).toBeNull();
  });

  it("reports a send and offers the next batch while people are left", () => {
    const sent = { ...dryRun, dryRun: false, sent: 20, skipped: 1, failed: 2, remaining: 1213 };
    const { onSend, rerender } = renderSection({ result: sent });
    expect(screen.getByTestId("legal-notice-count").textContent).toBe(
      "Sent to 20 people. 1,213 left to send.",
    );
    expect(screen.getByText(/1 skipped/).textContent).toContain("2 could not be sent");
    fireEvent.click(screen.getByRole("button", { name: "Send the next batch" }));
    expect(onSend).toHaveBeenCalledWith("terms");

    rerender(
      <LegalNoticeSection
        error={null}
        pending={false}
        result={{ ...sent, skipped: 0, failed: 0, remaining: 0 }}
        onCheck={vi.fn()}
        onSend={vi.fn()}
      />,
    );
    expect(screen.queryByTestId("legal-notice-next")).toBeNull();
    expect(screen.queryByText(/skipped/)).toBeNull();
  });

  it("announces the count politely, for a check and for a send", () => {
    const { rerender } = renderSection({ result: dryRun });
    expect(screen.getByTestId("legal-notice-count").getAttribute("aria-live")).toBe("polite");
    rerender(
      <LegalNoticeSection
        error={null}
        pending={false}
        result={{ ...dryRun, dryRun: false, sent: 3, remaining: 1231 }}
        onCheck={vi.fn()}
        onSend={vi.fn()}
      />,
    );
    const count = screen.getByTestId("legal-notice-count");
    expect(count.getAttribute("aria-live")).toBe("polite");
    expect(count.textContent).toBe("Sent to 3 people. 1,231 left to send.");
  });

  it("shows the result only for the page it was about", () => {
    renderSection({ result: dryRun });
    fireEvent.click(screen.getByRole("radio", { name: "Privacy notice" }));
    expect(screen.queryByTestId("legal-notice-details")).toBeNull();
    expect(screen.queryByTestId("legal-notice-send")).toBeNull();
  });

  it.each([
    ["mail_not_configured", "Email is not set up on the server yet. Nothing was sent."],
    [
      "not_ready",
      "This version cannot be sent yet, or a send is already running. Try again shortly.",
    ],
    [
      "mail_rejected",
      "The email service refused to send, so the batch stopped. Check the API key and the sending domain in Resend.",
    ],
    ["failed", "We could not do that. Try again."],
  ] as const)("shows the fixed words for %s", (error, words) => {
    renderSection({ error });
    expect(screen.getByRole("alert").textContent).toBe(words);
    expect(screen.queryByRole("button", { name: /Sign in again/ })).toBeNull();
  });

  it("offers signing in again, back to the same tab, when the last sign-in is too old", () => {
    renderSection({ error: "recent_login_required" });
    expect(screen.getByRole("alert").textContent).toBe(RECENT_LOGIN);
    expect(
      screen.getByRole("button", { name: "Sign in again to /app/settings?tab=general" }),
    ).toBeDefined();
  });
});
