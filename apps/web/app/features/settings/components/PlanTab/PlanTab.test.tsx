import type { EntitlementsResponse } from "@flump/api-contract";
import { RECENT_LOGIN } from "@flump/copy/conflict";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRoutesStub, useLoaderData } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  ADMIN_PLUS_FAILED,
  ADMIN_PLUS_LABEL,
} from "~/features/plus/components/PlanSection/PlanSection";
import { PlanTab } from "./PlanTab";

// The tab posts through fetchers; the global setup stubs parts of react-router.
vi.mock("react-router", async () => await vi.importActual("react-router"));

/** The Plan tab with a Stripe plan, inside a data router. */
function StripePlanTab() {
  return (
    <PlanTab
      plan={{ plus: true, until: "2027-01-16T12:00:00.000Z", source: "stripe", shared: false }}
    />
  );
}

/** A non-admin Plan tab with a free plan, inside a data router. */
function PlanTabWithFreePlan() {
  return <PlanTab plan={{ plus: false, until: null, source: null, shared: false }} />;
}

/** The Plan tab of somebody whose Plus another person pays for. */
function MemberPlanTab() {
  return (
    <PlanTab
      plan={{ plus: true, until: null, source: null, shared: true }}
      plusSharing={{
        paysForTwo: false,
        canMoveTo: [],
        secondPerson: null,
        invitation: null,
        paidForByOther: { endsAt: null },
      }}
    />
  );
}

/** An admin Plan tab whose switch state could not be read. */
function AdminPlanTabUnreadSwitch() {
  return (
    <PlanTab
      adminPlusEnabled={null}
      plan={{ plus: false, until: null, source: null, shared: false }}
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

/** An admin Plan tab reading its plan and switch state from the route loader. */
function AdminPlanTabFromLoader() {
  const { plan, adminPlusEnabled } = useLoaderData<AdminLoaderData>();
  return <PlanTab adminPlusEnabled={adminPlusEnabled} plan={plan} />;
}

describe("<PlanTab />", () => {
  it("shows the plan, wired to the portal", async () => {
    const received: Array<Record<string, FormDataEntryValue>> = [];
    const Stub = createRoutesStub([
      {
        path: "/",
        Component: StripePlanTab,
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

  it("shows a plan for two under the plan, with the way to leave it", async () => {
    const Stub = createRoutesStub([{ path: "/", Component: MemberPlanTab }]);
    render(<Stub initialEntries={["/"]} />);
    expect(await screen.findByRole("heading", { name: "Flump Plus for two" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Leave their plan" })).toBeDefined();
  });

  it("hides the admin Plus switch for non-admins and when its state was not read", async () => {
    const StubFree = createRoutesStub([{ path: "/", Component: PlanTabWithFreePlan }]);
    const first = render(<StubFree initialEntries={["/"]} />);
    expect(await screen.findByRole("heading", { name: "Your plan" })).toBeDefined();
    expect(screen.queryByRole("switch", { name: ADMIN_PLUS_LABEL })).toBeNull();
    first.unmount();

    const StubUnread = createRoutesStub([{ path: "/", Component: AdminPlanTabUnreadSwitch }]);
    const second = render(<StubUnread initialEntries={["/"]} />);
    expect(await screen.findByRole("heading", { name: "Your plan" })).toBeDefined();
    expect(screen.queryByRole("switch", { name: ADMIN_PLUS_LABEL })).toBeNull();
    second.unmount();
  });

  it("shows the switch on from the manual grant even when another open-ended grant is the plan's source, and can turn it off", async () => {
    const submitted: Array<Record<string, FormDataEntryValue>> = [];
    const state: AdminToggleHarnessState = {
      plan: { plus: true, until: null, source: "stripe", shared: false },
      adminPlusEnabled: true,
      shouldFail: false,
    };
    const Stub = createRoutesStub([
      {
        path: "/",
        loader: () => ({ plan: state.plan, adminPlusEnabled: state.adminPlusEnabled }),
        Component: AdminPlanTabFromLoader,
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
      plan: { plus: false, until: null, source: null, shared: false },
      adminPlusEnabled: false,
      shouldFail: false,
    };

    const Stub = createRoutesStub([
      {
        path: "/",
        loader: () => ({ plan: state.plan, adminPlusEnabled: state.adminPlusEnabled }),
        Component: AdminPlanTabFromLoader,
        action: async ({ request }) => {
          const fields = Object.fromEntries(await request.formData());
          submitted.push(fields);
          if (state.shouldFail) {
            return { intent: "admin-plus", ok: false };
          }
          state.adminPlusEnabled = fields.enabled === "true";
          state.plan = state.adminPlusEnabled
            ? { plus: true, until: null, source: "manual", shared: false }
            : { plus: false, until: null, source: null, shared: false };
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
      `Error: ${ADMIN_PLUS_FAILED}`,
    );
    expect(toggle).toHaveProperty("checked", true);
  });

  it("offers a beta admin signing in again when the settings action asks for it", async () => {
    const Stub = createRoutesStub([
      {
        path: "/",
        loader: () => ({
          plan: { plus: false, until: null, source: null, shared: false },
          adminPlusEnabled: false,
        }),
        Component: AdminPlanTabFromLoader,
        action: () => ({ intent: "admin-plus", ok: false, signInAgain: true }),
      },
    ]);
    render(<Stub initialEntries={["/"]} />);
    fireEvent.click(await screen.findByRole("switch", { name: ADMIN_PLUS_LABEL }));
    expect(await screen.findByRole("button", { name: "Sign in again" })).toBeDefined();
    expect(screen.getByText(RECENT_LOGIN)).toBeDefined();
  });
});
