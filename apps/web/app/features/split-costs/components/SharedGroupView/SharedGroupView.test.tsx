import { render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PRIYA, SAM, SHARED_LISBON, TOM } from "../../splitCosts.fixtures";
import { SharedGroupGone } from "./SharedGroupGone";
import { SharedGroupView } from "./SharedGroupView";
import type { SharedGroupViewProps } from "./SharedGroupView";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const show = (props: Partial<SharedGroupViewProps> = {}) =>
  render(
    <MemoryRouter>
      <SharedGroupView
        group={SHARED_LISBON}
        offer={{ kind: "account", groups: true }}
        marketingUrl="https://site.example"
        me={null}
        {...props}
      />
    </MemoryRouter>,
  );
const list = (name: string) => within(screen.getByRole("list", { name }));
const hrefOf = (name: string) => screen.getByRole("link", { name }).getAttribute("href");

/** The page inside the app's own `<main>`. */
const inMain = (me: string | null) => (
  <MemoryRouter>
    <main id="main-content" tabIndex={-1}>
      <SharedGroupView group={SHARED_LISBON} offer={null} marketingUrl="/" me={me} />
    </main>
  </MemoryRouter>
);

// Which sections are open is remembered.
beforeEach(() => localStorage.clear());

describe("SharedGroupView", () => {
  it("shows the whole group before a name is chosen, and speaks to nobody as you", () => {
    show();
    // Sam paid 90.00 and is down for 55.00; Tom has paid back 10.00 of his 30.00.
    const people = list("People").getAllByRole("listitem");
    expect(people.map((row) => row.textContent)).toEqual([
      expect.stringMatching(/Sam.*Is owed £25\.00/),
      expect.stringMatching(/Priya.*Owes £5\.00/),
      expect.stringMatching(/Tom.*Owes £20\.00/),
    ]);
    expect(list("Settle up").getByText("Tom pays Sam")).toBeDefined();
    expect(list("Costs").getByText("19 Dec 2026, paid by Priya, paid as €58.00")).toBeDefined();
    expect(list("Payments").getByText("Tom paid Sam")).toBeDefined();
    expect(screen.queryByTestId("split-your-balance")).toBeNull();
    expect(screen.queryByText(/\byou\b/i, { selector: "li *" })).toBeNull();
    expect(hrefOf("Priya")).toBe(`/split?me=${PRIYA}`);
    expect(screen.queryByRole("link", { name: "Join this group" })).toBeNull();
  });

  it("shows where the chosen person stands, and a way to join as them", () => {
    show({ me: TOM, offer: { kind: "join", groups: true } });
    const hero = within(screen.getByTestId("split-your-balance"));
    expect(hero.getByText("You owe")).toBeDefined();
    expect(hero.getByText("£20.00")).toBeDefined();
    expect(hero.getByText("Your cost is £30.00.")).toBeDefined();
    expect(list("Settle up").getByText("You pay Sam")).toBeDefined();
    expect(list("Costs").getByText("Your part £30.00")).toBeDefined();
    expect(hrefOf("Join this group")).toBe(`/split/join?me=${TOM}`);
    expect(hrefOf("Choose another name")).toBe("/split");
  });

  it("moves on to the page's start when a name is chosen, and says who it is for", async () => {
    const { rerender } = render(inMain(null));
    expect(document.activeElement).toBe(document.body);
    screen.getByRole("link", { name: "Tom" }).focus();
    rerender(inMain(TOM));
    expect(document.activeElement).toBe(screen.getByRole("main"));
    await waitFor(() =>
      expect(screen.getByRole("status").textContent).toBe("You are looking at this as Tom."),
    );
  });

  it("offers no joining when it could not work, and never a way to change anything", () => {
    show({ me: SAM, offer: null });
    expect(screen.queryByText("Add your own costs")).toBeNull();
    expect(document.querySelector("form, input")).toBeNull();
    expect(hrefOf("Made with Flump, free to use")).toBe("https://site.example");
  });

  it("passes the chosen person to the offer", () => {
    show({ me: TOM });
    expect(hrefOf("Get started")).toBe(
      `/signup?returnTo=${encodeURIComponent(`/split/join?me=${TOM}`)}`,
    );
  });

  it("links to what the privacy notice says to someone who was added to a group", () => {
    show();
    expect(hrefOf("How Flump uses these details")).toBe(
      "https://site.example/privacy#expense-groups",
    );
  });

  it("does not offer the name of somebody whose name has gone", () => {
    const [sam, ...rest] = SHARED_LISBON.people;
    show({ group: { ...SHARED_LISBON, people: [{ ...sam, name: null, hasLeft: true }, ...rest] } });
    const who = screen.getByRole("link", { name: "Priya" }).closest("ul");
    expect(who?.children).toHaveLength(2);
    expect(list("People").getByText("Former member")).toBeDefined();
  });

  it("says a group with no costs has none", () => {
    show({ group: { ...SHARED_LISBON, costs: [], payments: [] } });
    expect(screen.getByText("Nobody has added a cost.")).toBeDefined();
    expect(screen.queryByText("Settle up")).toBeNull();
  });
});

describe("SharedGroupGone", () => {
  it("says what to do, and not whether there ever was a group", () => {
    render(<SharedGroupGone />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("This link does not work");
    expect(screen.getByText(/ask someone in the group for a new one/)).toBeDefined();
  });
});
