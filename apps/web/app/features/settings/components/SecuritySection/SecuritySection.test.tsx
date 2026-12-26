import { ToastProvider } from "@repo/ui";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { SecuritySection } from "./SecuritySection";

const mockSendResetEmail = vi
  .fn()
  .mockResolvedValue({ success: true, message: "Reset email sent" });

vi.mock("~/hooks/useUserProfile", async () => {
  const actual: typeof import("~/hooks/useUserProfile") =
    await vi.importActual("~/hooks/useUserProfile");
  return {
    ...actual,
    useUserProfile: () => ({
      profile: actual.DEFAULT_PROFILE,
      sendPasswordResetEmail: mockSendResetEmail,
    }),
  };
});

describe("<SecuritySection />", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sends a password reset email directly and shows fixed copy, never the server's", async () => {
    render(<SecuritySection />);
    fireEvent.click(screen.getByTestId("change-password-trigger"));
    await waitFor(() => expect(mockSendResetEmail).toHaveBeenCalledTimes(1));
    expect(mockSendResetEmail).toHaveBeenCalledWith();
    expect((await screen.findByTestId("password-reset-status")).textContent).toBe(
      "We have emailed you a link to choose a new password.",
    );
  });

  it("raises a toast as well as the status line when the email is sent", async () => {
    render(
      <ToastProvider>
        <SecuritySection />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByTestId("change-password-trigger"));
    expect(await screen.findByTestId("password-reset-status")).toBeDefined();
    expect(await screen.findByText("Email sent")).toBeDefined();
  });

  it("shows the fixed error, never the server's message, when the email fails", async () => {
    mockSendResetEmail.mockRejectedValueOnce(new Error("Failed to send password reset email"));
    render(<SecuritySection />);
    fireEvent.click(screen.getByTestId("change-password-trigger"));
    expect((await screen.findByTestId("password-reset-error")).textContent).toBe(
      "We could not send the email. Your password is unchanged. Try again.",
    );
  });

  it("is titled Security, at the anchor other pages link to, and leaves the email to Your details", () => {
    const { container } = render(<SecuritySection />);
    expect(screen.getByRole("heading", { level: 2, name: "Security" })).toBeDefined();
    expect(container.querySelector("#settings-security")).not.toBeNull();
    expect(screen.queryByText("Account email")).toBeNull();
  });
});
