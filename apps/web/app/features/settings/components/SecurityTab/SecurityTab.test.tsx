import type { EntitlementsResponse } from "@flump/api-contract";
import { ToastProvider } from "@repo/ui";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRoutesStub, useLoaderData } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  ADMIN_PLUS_FAILED,
  ADMIN_PLUS_LABEL,
} from "~/features/plus/components/PlanSection/PlanSection";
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

/** An admin's Security tab with no plan (the plus area off), inside a data router. */
function AdminSecurityTab() {
  return <SecurityTab email="sam@example.com" isBetaAdmin />;
}

/** An admin's Security tab with the switch state read but no plan, inside a data router. */
function AdminSecurityTabNoPlan() {
  return <SecurityTab adminPlusEnabled email="admin@example.com" isBetaAdmin />;
}

/** The Security tab with a Stripe plan, inside a data router. */
function SecurityTabWithPlan() {
  return (
    <SecurityTab
      email="user@example.com"
      plan={{ plus: true, until: "2027-01-16T12:00:00.000Z", source: "stripe" }}
    />
  );
}

/** A non-admin Security tab with a free plan, inside a data router. */
function NonAdminSecurityTabWithPlan() {
  return (
    <SecurityTab
      adminPlusEnabled
      email="user@example.com"
      isBetaAdmin={false}
      plan={{ plus: false, until: null, source: null }}
    />
  );
}

/** An admin Security tab whose switch state could not be read. */
function AdminSecurityTabUnreadSwitch() {
  return (
    <SecurityTab
      adminPlusEnabled={null}
      email="admin@example.com"
      isBetaAdmin
      plan={{ plus: false, until: null, source: null }}
    />
  );
}

interface AdminLoaderData {
  plan: EntitlementsResponse;
  adminPlusEnabled: boolean;
}

interface AdminToggleHarnessState extends AdminLoaderData {
  shouldFail: boolean;
}

/** An admin Security tab reading its plan and switch state from the route loader. */
function AdminSecurityTabFromLoader() {
  const { plan, adminPlusEnabled } = useLoaderData<AdminLoaderData>();
  return (
    <SecurityTab
      adminPlusEnabled={adminPlusEnabled}
      email="admin@example.com"
      isBetaAdmin
      plan={plan}
    />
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
    expect(screen.getByTestId("plan-status").textContent).toBe("Paid until 16 January 2027");
    fireEvent.click(screen.getByRole("button", { name: "Manage subscription" }));
    await waitFor(() => expect(screen.getByTestId("plan-manage-error")).toBeDefined());
    expect(received).toEqual([{ intent: "portal" }]);
  });

  it("hides the admin Plus switch for non-admins, when its state was not read, and when the plus area is off", async () => {
    const StubNonAdmin = createRoutesStub([{ path: "/", Component: NonAdminSecurityTabWithPlan }]);
    const first = render(<StubNonAdmin initialEntries={["/"]} />);
    expect(await screen.findByRole("heading", { name: "Your plan" })).toBeDefined();
    expect(screen.queryByRole("switch", { name: ADMIN_PLUS_LABEL })).toBeNull();
    first.unmount();

    const StubUnread = createRoutesStub([{ path: "/", Component: AdminSecurityTabUnreadSwitch }]);
    const second = render(<StubUnread initialEntries={["/"]} />);
    expect(await screen.findByRole("heading", { name: "Your plan" })).toBeDefined();
    expect(screen.queryByRole("switch", { name: ADMIN_PLUS_LABEL })).toBeNull();
    second.unmount();

    const StubNoPlan = createRoutesStub([{ path: "/", Component: AdminSecurityTabNoPlan }]);
    render(<StubNoPlan initialEntries={["/"]} />);
    expect(await screen.findByRole("heading", { name: "Legal change emails" })).toBeDefined();
    expect(screen.queryByRole("heading", { name: "Your plan" })).toBeNull();
    expect(screen.queryByRole("switch", { name: ADMIN_PLUS_LABEL })).toBeNull();
  });

  it("shows the switch on from the manual grant even when another open-ended grant is the plan's source, and can turn it off", async () => {
    const submitted: Array<Record<string, FormDataEntryValue>> = [];
    const state: AdminToggleHarnessState = {
      plan: { plus: true, until: null, source: "stripe" },
      adminPlusEnabled: true,
      shouldFail: false,
    };
    const Stub = createRoutesStub([
      {
        path: "/",
        loader: () => ({ plan: state.plan, adminPlusEnabled: state.adminPlusEnabled }),
        Component: AdminSecurityTabFromLoader,
        action: async ({ request }) => {
          const fields = Object.fromEntries(await request.formData());
          submitted.push(fields);
          state.adminPlusEnabled = fields.enabled === "true";
          return {
            intent: "admin-plus",
            ok: true,
            adminPlus: { enabled: state.adminPlusEnabled, entitlements: state.plan },
          };
        },
      },
    ]);
    render(<Stub initialEntries={["/"]} />);
    const toggle = await screen.findByRole("switch", { name: ADMIN_PLUS_LABEL });
    expect(toggle).toHaveProperty("checked", true);

    fireEvent.click(toggle);
    await waitFor(() => expect(submitted).toHaveLength(1));
    expect(submitted[0]).toEqual({ intent: "admin-plus", enabled: "false" });
    await waitFor(() => expect(toggle).toHaveProperty("checked", false));
  });

  it("lets a beta admin toggle manual Plus through the settings action, revalidates, and reports errors", async () => {
    const submitted: Array<Record<string, FormDataEntryValue>> = [];
    const state: AdminToggleHarnessState = {
      plan: { plus: false, until: null, source: null },
      adminPlusEnabled: false,
      shouldFail: false,
    };

    const Stub = createRoutesStub([
      {
        path: "/",
        loader: () => ({ plan: state.plan, adminPlusEnabled: state.adminPlusEnabled }),
        Component: AdminSecurityTabFromLoader,
        action: async ({ request }) => {
          const fields = Object.fromEntries(await request.formData());
          submitted.push(fields);
          if (state.shouldFail) {
            return { intent: "admin-plus", ok: false };
          }
          state.adminPlusEnabled = fields.enabled === "true";
          state.plan = state.adminPlusEnabled
            ? { plus: true, until: null, source: "manual" }
            : { plus: false, until: null, source: null };
          return {
            intent: "admin-plus",
            ok: true,
            adminPlus: { enabled: state.adminPlusEnabled, entitlements: state.plan },
          };
        },
      },
    ]);
    render(<Stub initialEntries={["/"]} />);
    const toggle = await screen.findByRole("switch", { name: ADMIN_PLUS_LABEL });
    expect(toggle).toHaveProperty("checked", false);

    fireEvent.click(toggle);
    await waitFor(() => expect(submitted).toHaveLength(1));
    expect(submitted[0]).toEqual({ intent: "admin-plus", enabled: "true" });
    await waitFor(() => expect(toggle).toHaveProperty("checked", true));

    state.shouldFail = true;
    fireEvent.click(toggle);
    await waitFor(() => expect(submitted).toHaveLength(2));
    expect(submitted[1]).toEqual({ intent: "admin-plus", enabled: "false" });
    expect((await screen.findByTestId("plan-admin-plus-error")).textContent).toBe(
      `Warning: ${ADMIN_PLUS_FAILED}`,
    );
    expect(toggle).toHaveProperty("checked", true);
  });
});
