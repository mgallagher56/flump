import { WEB_DELETE } from "@flump/copy/accountData";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import type { DeleteAccountStatus } from "~/features/settings/account";
import { DeleteAccountSection, IDENTITY_PENDING_MESSAGE } from "./DeleteAccountSection";

const plusOn = vi.fn(() => true);
vi.mock("~/features/plus/usePlusOn", () => ({ usePlusOn: () => plusOn() }));

const setup = (status: DeleteAccountStatus = "idle", offerBusiness?: boolean) => {
  const onConfirm = vi.fn();
  const props = { offerBusiness, onConfirm };
  const view = render(<DeleteAccountSection {...props} status={status} />);
  fireEvent.click(screen.getByTestId("delete-account-trigger"));
  const rerender = (next: DeleteAccountStatus) =>
    view.rerender(<DeleteAccountSection {...props} status={next} />);
  return { onConfirm, rerender };
};

const typePhrase = (value: string) =>
  fireEvent.change(screen.getByLabelText(/to confirm/i), { target: { value } });

describe("<DeleteAccountSection />", () => {
  it("does nothing until the dialog is opened", () => {
    const onConfirm = vi.fn();
    render(<DeleteAccountSection status="idle" onConfirm={onConfirm} />);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("explains what is removed and keeps the delete button disabled until DELETE is typed", () => {
    const { onConfirm } = setup();
    const dialog = screen.getByRole("alertdialog");
    expect(dialog.textContent).toContain("This deletes the following for good:");
    expect(dialog.textContent).toContain("Your sign-in");
    expect(dialog.textContent).toContain("Your AI connections and their activity log");
    expect(dialog.textContent).toContain("with no personal details, for 24 months");

    const confirm = screen.getByRole("button", { name: "Delete my account" }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    typePhrase("DELET");
    expect(confirm.disabled).toBe(true);
    fireEvent.click(confirm);
    expect(onConfirm).not.toHaveBeenCalled();

    typePhrase("DELETE");
    expect(confirm.disabled).toBe(false);
    fireEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["on", true],
    ["off", false],
  ])("with Flump Plus %s, says so or not: a plan bought in a store is cancelled there", (_, on) => {
    plusOn.mockReturnValue(on);
    setup();
    expect(screen.getByRole("alertdialog").textContent?.includes(WEB_DELETE.storePlan)).toBe(on);
  });

  it("submits once even when the button is clicked twice quickly", () => {
    const { onConfirm } = setup();
    typePhrase("DELETE");
    const confirm = screen.getByRole("button", { name: "Delete my account" });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("shows a pending state while the request runs", () => {
    const { rerender } = setup();
    typePhrase("DELETE");
    fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
    rerender("submitting");
    const pending = screen.getByRole("button", { name: "Deleting" }) as HTMLButtonElement;
    // Stays focusable while pending so focus does not drop to the page.
    expect(pending.disabled).toBe(false);
    expect(pending.getAttribute("aria-disabled")).toBe("true");
    expect(pending.getAttribute("aria-busy")).toBe("true");
  });

  it("announces a generic failure and keeps the dialog open", () => {
    const { rerender } = setup();
    typePhrase("DELETE");
    fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
    rerender("submitting");
    rerender("failed");
    expect(screen.getByRole("alert").textContent).toBe(
      "We could not delete your account. Try again.",
    );
    expect(screen.getByRole("alertdialog")).toBeDefined();
  });

  it("explains a rate limit", () => {
    const { rerender } = setup();
    typePhrase("DELETE");
    fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
    rerender("rate_limited");
    expect(screen.getByRole("alert").textContent).toContain("Wait a little");
  });

  it("asks for a fresh sign-in when the backend needs a recent login", () => {
    const { rerender } = setup();
    typePhrase("DELETE");
    fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
    expect(screen.queryByRole("button", { name: "Sign in again" })).toBeNull();
    rerender("submitting");
    rerender("recent_login_required");
    expect(screen.getByRole("alert").textContent).toBe(
      "For your security, sign in again, then try again.",
    );
    expect(screen.getByRole("button", { name: "Sign in again" })).toBeDefined();
  });

  it("is refused while others use the business, and leads there", () => {
    const { onConfirm, rerender } = setup();
    typePhrase("DELETE");
    fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
    expect(onConfirm).toHaveBeenCalledOnce();
    rerender("submitting");
    rerender("business_has_people");
    expect(screen.getByRole("alert").textContent).toContain("cannot be deleted yet");
    expect(
      screen.getByRole("link", { name: "Go to the people in your business" }).getAttribute("href"),
    ).toBe("/app/business/people");
  });

  it("says how to go on where the business cannot be opened yet", () => {
    const { rerender } = setup("idle", false);
    typePhrase("DELETE");
    fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
    rerender("submitting");
    rerender("business_has_people");
    expect(screen.getByRole("alert").textContent).toContain("agree to the terms");
    expect(screen.getByRole("alert").textContent).toContain("support@flump.io");
    expect(screen.queryByRole("link", { name: "Go to the people in your business" })).toBeNull();
  });

  it("offers a retry when the login could not be removed", () => {
    const { onConfirm, rerender } = setup();
    typePhrase("DELETE");
    fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
    rerender("submitting");
    rerender("identity_pending");
    expect(screen.getByRole("alert").textContent).toBe(IDENTITY_PENDING_MESSAGE);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onConfirm).toHaveBeenCalledTimes(2);
  });

  it("does not show an earlier failure when the dialog is reopened", () => {
    const { rerender } = setup();
    typePhrase("DELETE");
    fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
    rerender("failed");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByTestId("delete-account-trigger"));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
