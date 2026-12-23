import { ToastProvider } from "@repo/ui";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRoutesStub } from "react-router";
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

/** An admin's Security tab inside a data router. */
const AdminOpenSecurityTab = () => <SecurityTab isBetaAdmin isInviteOnly={false} />;
function AdminSecurityTab() {
  return <SecurityTab email="sam@example.com" isBetaAdmin />;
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

  it("links a beta admin to the invites page, the feedback inbox and the rollout page, and shows none to anyone else", async () => {
    // A data router: the admin's legal change emails section posts through a fetcher.
    const Stub = createRoutesStub([{ path: "/", Component: AdminSecurityTab }]);
    const { unmount } = render(<Stub initialEntries={["/"]} />);
    expect((await screen.findByRole("link", { name: "Manage invites" })).getAttribute("href")).toBe(
      "/app/invites",
    );
    expect(screen.getByRole("link", { name: "Open feedback inbox" }).getAttribute("href")).toBe(
      "/app/feedback",
    );
    expect(screen.getByRole("link", { name: "Manage rollout" }).getAttribute("href")).toBe(
      "/app/features",
    );
    unmount();
    const Open = createRoutesStub([{ path: "/", Component: AdminOpenSecurityTab }]);
    const open = render(<Open initialEntries={["/"]} />);
    expect(await screen.findByRole("link", { name: "Manage rollout" })).toBeDefined();
    expect(screen.queryByRole("link", { name: "Manage invites" })).toBeNull();
    open.unmount();
    render(<SecurityTab email="sam@example.com" />);
    expect(screen.queryByRole("link", { name: "Manage invites" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Open feedback inbox" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Manage rollout" })).toBeNull();
    expect(screen.queryByText("Invites")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Legal change emails" })).toBeNull();
  });

  it("gives a beta admin the legal change emails section, wired to the settings action", async () => {
    const submitted: Array<Record<string, FormDataEntryValue>> = [];
    const Stub = createRoutesStub([
      {
        path: "/",
        Component: AdminSecurityTab,
        action: async ({ request }) => {
          submitted.push(Object.fromEntries(await request.formData()));
          return {
            intent: "legal-notices",
            ok: true,
            result: {
              document: "terms",
              version: "0.2",
              effectiveFrom: "2026-12-25",
              summary: "A change.",
              mailConfigured: true,
              dryRun: true,
              pending: 3,
              sent: 0,
              skipped: 0,
              failed: 0,
              remaining: 3,
            },
          };
        },
      },
    ]);
    render(<Stub initialEntries={["/"]} />);
    fireEvent.click(await screen.findByRole("button", { name: "Check who gets it" }));
    expect(await screen.findByRole("button", { name: "Send to 3 people" })).toBeDefined();
    expect(submitted).toEqual([{ intent: "legal-notices", document: "terms", dryRun: "true" }]);
  });
});
