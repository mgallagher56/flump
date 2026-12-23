import { PageActionsProvider, useRegisteredPageActions } from "@repo/ui";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { buildWorkspacePicture } from "~/utils/financialPicture";
import AccountsContainer from "./AccountsContainer";

/**
 * What the person sees in the cases a mutation run showed AccountsContainer.test.tsx does not
 * check: the household's figures, the phone menu and the check-in's net worth.
 */

const router = vi.hoisted(() => ({ loaderData: {} as object, params: new URLSearchParams() }));

vi.mock("react-router", async () => ({
  ...(await vi.importActual<typeof import("react-router")>("react-router")),
  useLoaderData: () => router.loaderData,
  useLocation: () => ({ search: "", pathname: "/app/accounts" }),
  useRevalidator: () => ({ revalidate: vi.fn(), state: "idle" }),
  useRouteLoaderData: () => undefined,
  useSearchParams: () => [router.params, vi.fn()],
  useFetcher: () => ({ submit: vi.fn(), state: "idle", data: null }),
  Link: ({ to, children, ...rest }: { to: string; children: ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

const current = { id: "a1", name: "Everyday", type: "Current", balance: 5000 };
const pension = { id: "p1", name: "Work pension", type: "Pension", balance: 40_000 };

const load = (rows: Parameters<typeof buildWorkspacePicture>[0], more: object = {}) => {
  router.loaderData = { ...rows, netWorth: buildWorkspacePicture(rows).netWorth, ...more };
};

/** The phone menu's list of this page's actions, as the app shell reads it. */
const PhoneMenu = () => (
  <output aria-label="Phone menu">
    {useRegisteredPageActions()
      .map((action) => action.label)
      .join(", ")}
  </output>
);
const phoneMenu = () => screen.getByRole("status", { name: "Phone menu" }).textContent;
const page = () => (
  <PageActionsProvider>
    <PhoneMenu />
    <AccountsContainer />
  </PageActionsProvider>
);
const show = () => render(page());
const openHousehold = async () => {
  const tab = screen.getByRole("tab", { name: "Household" });
  fireEvent.mouseDown(tab);
  fireEvent.click(tab);
  expect(await screen.findByText(NOTHING_SHARED)).toBeDefined();
};

/** A household where nothing is shared yet. */
const household = { withName: "Sam", view: { accounts: [] } };
const NOTHING_SHARED = "No shared accounts yet";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-06-15T12:00:00Z"));
  router.params = new URLSearchParams();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("AccountsContainer: what the person gets", () => {
  it("shows their own accounts first, then the household's in their place", async () => {
    load({ accounts: [current] }, { householdView: household });
    show();
    expect(screen.getByRole("link", { name: /Everyday/ })).toBeDefined();
    expect(screen.queryByText(NOTHING_SHARED)).toBeNull();
    expect(phoneMenu()).toBe("Start monthly check-in, Add account");

    await openHousehold();
    expect(screen.queryByRole("link", { name: /Everyday/ })).toBeNull();
    // Adding and checking in are for the person's own accounts.
    expect(phoneMenu()).toBe("");
  });

  it("goes back to their own accounts when a reload finds the household gone", async () => {
    load({ accounts: [current] }, { householdView: household });
    const { rerender } = show();
    await openHousehold();
    load({ accounts: [current] });
    rerender(page());
    expect(screen.getByRole("link", { name: /Everyday/ })).toBeDefined();
    expect(screen.queryByText(NOTHING_SHARED)).toBeNull();
  });

  it("offers no check-in to the phone menu until there is an account", () => {
    load({ accounts: [] });
    show();
    expect(phoneMenu()).toBe("");
  });

  it("has one Add account button in the empty page", () => {
    load({ accounts: [] });
    show();
    expect(screen.getAllByText("Add account")).toHaveLength(1);
  });

  it.each([
    // The pension is left out by default: 5,000. Counted: 5,000 + 40,000.
    [{}, "£5,000"],
    [{ netWorthCountsPension: true }, "£45,000"],
  ])("finishes the check-in with net worth as the choices %o count it", (userProfile, total) => {
    router.params = new URLSearchParams("checkIn=1");
    load(
      {
        accounts: [current, pension],
        accountDetails: [
          { accountId: "a1", year: 2026, month: 6, value: 5000 },
          { accountId: "p1", year: 2026, month: 6, value: 40_000 },
        ],
        userProfile,
      },
      { latestCheckInMonth: "2026-06" },
    );
    show();
    expect(screen.getByTestId("checkin-summary").textContent).toContain(`Net worth${total}`);
  });
});
