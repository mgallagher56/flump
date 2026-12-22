import { screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import customRender from "~/testUtils/customRender";
import { AccountRows } from "./AccountRows";

// The shared setup's Link renders its children only; here it is an anchor, so its target shows.
vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    Link: ({ to, children, ...rest }: { to: string; children?: ReactNode }) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
  };
});

const row = { id: "a/1", name: "Everyday", type: "Current", detail: "Current account" };

describe("AccountRows", () => {
  it("opens the account from the whole row, with its icon, type and figure", () => {
    customRender(<AccountRows label="Accounts" rows={[{ ...row, value: 2350 }]} />);
    const item = screen.getByRole("listitem");
    expect(within(item).getByRole("link", { name: "Everyday" }).getAttribute("href")).toBe(
      "/app/accounts/a%2F1",
    );
    expect(item.textContent).toContain("Current account");
    expect(item.textContent).toContain("£2,350");
    expect(item.querySelector("svg")).not.toBeNull();
    // The user's own rows are budgeted per row (P1.4).
    expect(item.hasAttribute("data-list-row")).toBe(true);
  });

  it("says Not set for a figure that is not known, and nothing for one left out", () => {
    customRender(
      <AccountRows
        label="Accounts"
        rows={[
          { ...row, value: null },
          { ...row, id: "a2", name: "Only pot" },
        ]}
      />,
    );
    const [unknown, none] = screen.getAllByRole("listitem");
    expect(unknown?.textContent).toContain("Not set");
    expect(none?.textContent).toBe("Only potCurrent account");
  });

  it("reads a row's note out with its link", () => {
    customRender(
      <AccountRows
        label="Accounts"
        rows={[{ ...row, value: 1, note: { id: "n1", text: "Check this balance" } }]}
      />,
    );
    const link = screen.getByRole("link", { name: "Everyday" });
    expect(link.getAttribute("aria-describedby")).toBe("n1");
    expect(document.getElementById("n1")?.textContent).toBe("Check this balance");
  });

  it("lists accounts with no page to open as plain rows", () => {
    customRender(<AccountRows label="Accounts" opens={false} rows={[{ ...row, value: 1 }]} />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("Everyday")).toBeDefined();
  });
});
