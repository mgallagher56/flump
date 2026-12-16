import { ToastProvider } from "@repo/ui";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRoutesStub, MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { SecurityTab } from "./SecurityTab";

// The admin section renders a router link; the global setup stubs parts of react-router.
vi.mock("react-router", async () => await vi.importActual("react-router"));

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

/** The Security tab with a lifetime Stripe plan, inside a data router. */
function SecurityTabWithPlan() {
  return (
    <SecurityTab email="user@example.com" plan={{ plus: true, until: null, source: "stripe" }} />
  );
}

describe("<SecurityTab />", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows the account email under How you sign in, with no unbacked Verified badge", () => {
    render(<SecurityTab email="jane.doe@example.com" />);
    expect(screen.getByRole("heading", { name: "How you sign in" })).toBeDefined();
    const display = screen.getByTestId("user-email-display");
    expect(display.textContent).toContain("jane.doe@example.com");
    expect(screen.queryByText("Verified")).toBeNull();
  });

  it("with no email in the sign-in token, says it cannot be shown rather than inventing one", () => {
    // An account always has an email; the token may carry no email claim (E12 S9 device check).
    render(<SecurityTab email={null} />);
    expect(screen.getByTestId("user-email-display").textContent).toBe(
      "Your email cannot be shown here right now.",
    );
    expect(screen.queryByText("Verified")).toBeNull();
  });

  it("sends a password reset email directly and shows fixed copy, never the server's", async () => {
    render(<SecurityTab email="user@example.com" />);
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
        <SecurityTab email="user@example.com" />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByTestId("change-password-trigger"));
    expect(await screen.findByTestId("password-reset-status")).toBeDefined();
    expect(await screen.findByText("Email sent")).toBeDefined();
  });

  it("shows the fixed error, never the server's message, when the email fails", async () => {
    mockSendResetEmail.mockRejectedValueOnce(new Error("Failed to send password reset email"));
    render(<SecurityTab email="user@example.com" />);
    fireEvent.click(screen.getByTestId("change-password-trigger"));
    expect((await screen.findByTestId("password-reset-error")).textContent).toBe(
      "We could not send the email. Your password is unchanged. Try again.",
    );
  });

  it("holds only how you sign in: Connect AI has its own tab", () => {
    render(<SecurityTab email="user@example.com" />);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "How you sign in",
    ]);
    expect(screen.queryByTestId("settings-imports-link")).toBeNull();
  });

  it("links a beta admin to the invites page, the feedback inbox and the rollout page, and shows none to anyone else", () => {
    const { unmount } = render(
      <MemoryRouter>
        <SecurityTab email="sam@example.com" isBetaAdmin />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "Manage invites" }).getAttribute("href")).toBe(
      "/app/invites",
    );
    expect(screen.getByRole("link", { name: "Open feedback inbox" }).getAttribute("href")).toBe(
      "/app/feedback",
    );
    expect(screen.getByRole("link", { name: "Manage rollout" }).getAttribute("href")).toBe(
      "/app/features",
    );
    unmount();
    render(<SecurityTab email="sam@example.com" />);
    expect(screen.queryByRole("link", { name: "Manage invites" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Open feedback inbox" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Manage rollout" })).toBeNull();
    expect(screen.queryByText("Invites")).toBeNull();
  });

  it("shows no plan section when the loader gave no plan (the plus area is off)", () => {
    render(<SecurityTab email="user@example.com" />);
    expect(screen.queryByRole("heading", { name: "Your plan" })).toBeNull();
  });

  it("shows the plan section, wired to the portal, when the loader gave a plan", async () => {
    const received: Array<Record<string, FormDataEntryValue>> = [];
    const Stub = createRoutesStub([
      {
        path: "/",
        Component: SecurityTabWithPlan,
      },
      {
        path: "/app/plus",
        children: [
          {
            index: true,
            action: async ({ request }) => {
              received.push(Object.fromEntries(await request.formData()));
              return { ok: false, intent: "portal", outcome: "failed" };
            },
          },
        ],
      },
    ]);
    render(<Stub initialEntries={["/"]} />);
    expect(await screen.findByRole("heading", { name: "Your plan" })).toBeDefined();
    expect(screen.getByTestId("plan-status").textContent).toBe("Lifetime");
    fireEvent.click(screen.getByRole("button", { name: "Manage subscription" }));
    await waitFor(() => expect(screen.getByTestId("plan-manage-error")).toBeDefined());
    expect(received).toEqual([{ intent: "portal" }]);
  });
});
