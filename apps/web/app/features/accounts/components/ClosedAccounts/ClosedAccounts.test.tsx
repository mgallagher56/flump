import { SECTION_OPEN_STORAGE_KEY, ToastProvider } from "@repo/ui";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { Mock } from "vite-plus/test";
import { ClosedAccounts } from "./ClosedAccounts";
import type { ClosedAccount } from "./ClosedAccounts";

const route = vi.hoisted((): { fetcher: { state: string; data: unknown; submit: Mock } } => ({
  fetcher: { state: "idle", data: undefined, submit: vi.fn() },
}));

// The shared setup's Link renders its children only; here it is an anchor, so its target shows.
vi.mock("react-router", async () => ({
  ...(await vi.importActual<typeof import("react-router")>("react-router")),
  Link: ({ to, children }: { to: string; children?: ReactNode }) => <a href={to}>{children}</a>,
  useFetcher: () => route.fetcher,
}));

// Whether the section is open is remembered on the device.
beforeEach(() => {
  window.localStorage.removeItem(SECTION_OPEN_STORAGE_KEY);
  route.fetcher = { state: "idle", data: undefined, submit: vi.fn() };
});

const saver: ClosedAccount = {
  id: "a1",
  name: "Holiday saver",
  type: "Saving",
  closedOn: "2026-12-22",
  updatedAt: "2026-12-22T09:00:00.000Z",
};
const card: ClosedAccount = {
  id: "a2",
  name: "Old card",
  type: "Credit Card",
  closedOn: "2026-09-01",
};
/** The section, then a row of the page's open accounts for each id in `open`. */
const page = (accounts: Array<ClosedAccount>, open: Array<string> = []) => (
  <ToastProvider>
    <ClosedAccounts accounts={accounts} />
    {open.map((id) => (
      <a data-account-row={id} href={`/app/accounts/${id}`} key={id}>
        Open {id}
      </a>
    ))}
  </ToastProvider>
);
const toggle = () => screen.getByRole("button", { name: /Closed accounts/ });

/** Opens the section and presses Reopen on the first account. */
const pressReopen = async (accounts: Array<ClosedAccount>) => {
  const view = render(page(accounts));
  await userEvent.click(toggle());
  await userEvent.click(screen.getByRole("button", { name: "Reopen Holiday saver" }));
  return view;
};
const answered = (data: unknown) => {
  route.fetcher = { ...route.fetcher, state: "idle", data };
};

describe("ClosedAccounts", () => {
  it("is not there with none closed", () => {
    const { container } = render(<ClosedAccounts accounts={[]} />);
    expect(container.innerHTML).toBe("");
  });

  it("starts shut to the count, then lists each with its day, its link and no figure", async () => {
    render(page([saver, card]));
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByTestId("accounts-closed").textContent).toContain("2 accounts");
    await userEvent.click(toggle());
    const list = screen.getByTestId("accounts-closed");
    expect(within(list).getByRole("link", { name: "Holiday saver" }).getAttribute("href")).toBe(
      "/app/accounts/a1",
    );
    expect(within(list).getByText("Closed on 22 Dec 2026")).toBeDefined();
    expect(within(list).getByText("Closed on 1 Sep 2026")).toBeDefined();
    expect(within(list).getAllByRole("button", { name: /^Reopen / })).toHaveLength(2);
    expect(list.textContent).not.toContain("£");
    expect(list.textContent).not.toContain("Not set");
  });

  it("counts one account as one", () => {
    render(page([saver]));
    expect(screen.getByTestId("accounts-closed").textContent).toContain("1 account");
  });

  it("Reopen sends that account with its version, once while it waits", async () => {
    await pressReopen([saver, card]);
    const reopen = screen.getByRole("button", { name: "Reopen Holiday saver" });
    expect(reopen.getAttribute("aria-busy")).toBe("true");
    await userEvent.click(screen.getByRole("button", { name: "Reopen Old card" }));
    expect(route.fetcher.submit.mock.calls).toEqual([
      [
        { intent: "reopen", accountId: "a1", version: "2026-12-22T09:00:00.000Z" },
        { method: "POST", action: "/app/accounts/a1" },
      ],
    ]);
  });

  it("once reopened, says so with its £0 balance and puts focus on the section's title", async () => {
    const { rerender } = await pressReopen([saver, card]);
    answered({ success: true });
    await act(async () => rerender(page([card], ["a1"])));
    expect(screen.getAllByText("Holiday saver reopened")).not.toHaveLength(0);
    expect(screen.getAllByText("Its balance is £0 until you update it.")).not.toHaveLength(0);
    expect(document.activeElement).toBe(toggle());
    // A later reload of the page says nothing more.
    const times = screen.getAllByText("Holiday saver reopened").length;
    await act(async () => rerender(page([{ ...card }], ["a1"])));
    expect(screen.getAllByText("Holiday saver reopened")).toHaveLength(times);
  });

  it("the last one reopened: the section goes, it is still said, and focus is on the account", async () => {
    const { rerender } = await pressReopen([saver]);
    answered({ success: true });
    await act(async () => rerender(page([], ["a1"])));
    expect(screen.queryByTestId("accounts-closed")).toBeNull();
    expect(screen.getAllByText("Holiday saver reopened")).not.toHaveLength(0);
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "Open a1" }));
  });

  it("a refusal shows its reason, keeps the row and can be tried again", async () => {
    const { rerender } = await pressReopen([saver]);
    answered({ success: false, error: "We could not reach Flump." });
    await act(async () => rerender(page([saver])));
    expect(screen.getByText("We could not reach Flump.")).toBeDefined();
    expect(screen.queryByText("Holiday saver reopened")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Reopen Holiday saver" }));
    expect(route.fetcher.submit).toHaveBeenCalledTimes(2);
  });
});
