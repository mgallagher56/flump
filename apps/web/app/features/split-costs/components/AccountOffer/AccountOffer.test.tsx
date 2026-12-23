import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { TOM } from "../../splitCosts.fixtures";
import { AccountOffer } from "./AccountOffer";
import type { AccountOfferProps } from "./AccountOffer";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const show = (offer: AccountOfferProps["offer"], chosen = false) =>
  render(
    <MemoryRouter>
      <AccountOffer me={chosen ? TOM : null} name={chosen ? "Tom" : null} offer={offer} />
    </MemoryRouter>,
  );
const links = () =>
  screen.queryAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")]);
const benefits = () =>
  within(screen.getByRole("list", { name: "With a Flump account" }))
    .getAllByRole("listitem")
    .map((item) => item.textContent);
const JOIN_AS_TOM = encodeURIComponent(`/split/join?me=${TOM}`);

describe("AccountOffer", () => {
  it("says what an account is for, and brings the reader back to the group", () => {
    show({ kind: "account", groups: true });
    expect(screen.getByRole("heading", { name: "Add your own costs" })).toBeDefined();
    expect(benefits()).toEqual([
      "Start a group of your own",
      "Plan a monthly budget and see what is left",
      "See your savings, debts and net worth together",
    ]);
    expect(links()).toEqual([
      ["Get started", "/signup?returnTo=%2Fsplit"],
      ["Sign in", "/login?returnTo=%2Fsplit"],
    ]);
    expect(screen.getAllByRole("img", { name: /, coming soon$/ })).toHaveLength(2);
  });

  it("brings a reader who chose a name back to join as that person", () => {
    show({ kind: "account", groups: true }, true);
    expect(links()).toEqual([
      ["Get started", `/signup?returnTo=${JOIN_AS_TOM}`],
      ["Sign in", `/login?returnTo=${JOIN_AS_TOM}`],
    ]);
  });

  it("promises nothing about groups while Group expenses is not open to everyone", () => {
    show({ kind: "account", groups: false }, true);
    expect(screen.getByRole("heading", { name: "What else Flump does" })).toBeDefined();
    expect(benefits()).toEqual([
      "Plan a monthly budget and see what is left",
      "See your savings, debts and net worth together",
    ]);
    expect(screen.queryByText(/costs here|group of your own/)).toBeNull();
    // Joining would be refused, so they come back to look.
    expect(links()).toEqual([
      ["Get started", "/signup?returnTo=%2Fsplit"],
      ["Sign in", "/login?returnTo=%2Fsplit"],
    ]);
  });

  it("offers somebody signed in joining alone, once they choose a name", () => {
    const { container, unmount } = show({ kind: "join", groups: true });
    expect(container.textContent).toBe("");
    unmount();
    show({ kind: "join", groups: true }, true);
    expect(links()).toEqual([["Join this group", `/split/join?me=${TOM}`]]);
    expect(screen.queryByRole("img")).toBeNull();
  });
});
