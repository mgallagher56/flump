import { SECTION_OPEN_STORAGE_KEY } from "@repo/ui";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { ClosedAccounts } from "./ClosedAccounts";
import type { ClosedAccount } from "./ClosedAccounts";

// The shared setup's Link renders its children only; here it is an anchor, so its target shows.
vi.mock("react-router", async () => ({
  ...(await vi.importActual<typeof import("react-router")>("react-router")),
  Link: ({ to, children }: { to: string; children?: ReactNode }) => <a href={to}>{children}</a>,
}));

// Whether the section is open is remembered on the device.
beforeEach(() => window.localStorage.removeItem(SECTION_OPEN_STORAGE_KEY));

const saver: ClosedAccount = {
  id: "a1",
  name: "Holiday saver",
  type: "Saving",
  closedOn: "2026-12-22",
};
const card: ClosedAccount = {
  id: "a2",
  name: "Old card",
  type: "Credit Card",
  closedOn: "2026-09-01",
};
const show = (accounts: Array<ClosedAccount>) => render(<ClosedAccounts accounts={accounts} />);

describe("ClosedAccounts", () => {
  it("is not there with none closed", () => {
    const { container } = show([]);
    expect(container.innerHTML).toBe("");
  });

  it("starts shut to the count, then lists each with its closing day, its link and no figure", async () => {
    show([saver, card]);
    const title = screen.getByRole("button", { name: /Closed accounts/ });
    expect(title.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByTestId("accounts-closed").textContent).toContain("2 accounts");
    await userEvent.click(title);
    const list = screen.getByTestId("accounts-closed");
    expect(within(list).getByRole("link", { name: "Holiday saver" }).getAttribute("href")).toBe(
      "/app/accounts/a1",
    );
    expect(within(list).getByText("Closed on 22 Dec 2026")).toBeDefined();
    expect(within(list).getByText("Closed on 1 Sep 2026")).toBeDefined();
    expect(list.textContent).not.toContain("£");
    expect(list.textContent).not.toContain("Not set");
  });

  it("counts one account as one", () => {
    show([saver]);
    expect(screen.getByTestId("accounts-closed").textContent).toContain("1 account");
  });
});
