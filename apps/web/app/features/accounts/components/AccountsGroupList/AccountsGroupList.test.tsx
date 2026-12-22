import { selectNetWorthTrend } from "@flump/finance-engine";
import { dataListRowLink } from "@repo/ui";
import { within } from "@testing-library/react";
import { describe, expect, test, vi } from "vite-plus/test";
import customRender from "~/testUtils/customRender";
import { OutsideUk } from "~/testUtils/outsideUk";
import type { AccountRow } from "../../accountRows";
import { AccountsGroupList } from "./AccountsGroupList";

vi.mock("react-router", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("react-router");
  return {
    ...actual,
    useLoaderData: () => ({ accounts: [], bankConnectionsEnabled: false }),
    Link: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
    useFetcher: () => ({ submit: vi.fn(), state: "idle", data: null, Form: "form" }),
  };
});

const row = (over: Partial<AccountRow>): AccountRow => ({
  id: "a1",
  name: "Monzo current",
  type: "Current",
  balance: 1200,
  changePercent: 4,
  favourable: true,
  ...over,
});

const props = { totalOwn: 0, totalOwe: 0, netWorth: 0, leftOut: [] };

describe("<AccountsGroupList />", () => {
  test("draws Home's trend bars beside net worth, and none before the first check-in", () => {
    const trend = selectNetWorthTrend(
      [
        { month: "2026-10", netWorth: 900, allCarried: false },
        { month: "2026-11", netWorth: 1100, allCarried: false },
      ],
      { now: { month: "2026-12", netWorth: 1200 } },
    );
    const { getByTestId, getByText, rerender, queryByTestId } = customRender(
      <AccountsGroupList {...props} netWorthTrend={trend} rows={[row({})]} />,
    );
    // Inside the hero card, so it reads as part of the figure.
    expect(
      getByTestId("accounts-net-worth").contains(getByTestId("accounts-net-worth-trend")),
    ).toBe(true);
    expect(getByText("Net worth at your last 2 monthly check-ins, oldest first.")).toBeDefined();
    rerender(<AccountsGroupList {...props} netWorthTrend={null} rows={[row({})]} />);
    expect(queryByTestId("accounts-net-worth-trend")).toBeNull();
  });

  test("leaves the page's one section gap below the hero, as Home does (P35)", () => {
    const { getByTestId } = customRender(
      <AccountsGroupList {...props} afterNetWorth={<span>after</span>} rows={[row({})]} />,
    );
    // The hero's block holds the hero, then the links and afterNetWorth as one group, spaced by
    // spacing.page.section (36px), the gap between PageBody sections on Home.
    let hero: HTMLElement | null = getByTestId("accounts-net-worth");
    while (
      hero?.parentElement &&
      !hero.parentElement.contains(getByTestId("accounts-view-history"))
    ) {
      hero = hero.parentElement;
    }
    const block = hero?.parentElement as HTMLElement;
    expect(block.className).toContain("gap_page.section");
    const after = hero?.nextElementSibling as HTMLElement;
    expect(after.contains(getByTestId("accounts-view-history"))).toBe(true);
    expect(after.textContent).toContain("after");
    // The list's own sections (hero block, then the groups) use the same gap.
    expect((block.parentElement as HTMLElement).className).toContain("gap_page.section");
  });

  test("splits rows into what you own and what you owe, each a list with a total", () => {
    const { getByRole, getByText, getByTestId, queryByRole, queryByText } = customRender(
      <AccountsGroupList
        leftOut={[]}
        netWorth={12_000}
        rows={[
          row({ id: "a1", name: "Monzo current", type: "Current", balance: 2000 }),
          row({ id: "h1", name: "Home (your estimate)", type: "Property", balance: 250_000 }),
          row({ id: "m1", name: "Nationwide", type: "Mortgage", balance: 240_000 }),
        ]}
        totalOwe={240_000}
        totalOwn={252_000}
      />,
    );
    const own = getByRole("list", { name: "What you own" });
    const owe = getByRole("list", { name: "What you owe" });
    expect(own.textContent).toContain("Home (your estimate)");
    expect(own.textContent).toContain("Property");
    expect(queryByRole("table")).toBeNull();
    expect(queryByRole("columnheader")).toBeNull();
    expect(owe.textContent).toContain("Nationwide");
    // A total shows only for a group with more than one row.
    expect(getByText("Total you own").nextElementSibling?.textContent).toBe("£252,000");
    expect(queryByText("Total you owe")).toBeNull();
    expect(getByTestId("accounts-net-worth").textContent).toContain("£12,000");
  });

  test("shows no change column: change on last month lives on the account page", () => {
    const { queryByText } = customRender(<AccountsGroupList {...props} rows={[row({})]} />);
    expect(queryByText(/on last month/i)).toBeNull();
    expect(queryByText("No earlier month")).toBeNull();
  });

  test("shows whole pounds, never pence", () => {
    const { container } = customRender(
      <AccountsGroupList {...props} rows={[row({ balance: 2450.5 })]} />,
    );
    expect(container.textContent).toContain("£2,451");
    expect(container.textContent).not.toContain(".50");
  });

  test("each account link rings its whole row; the ISA link keeps its own ring", () => {
    const { getByRole } = customRender(
      <AccountsGroupList
        {...props}
        rows={[row({ id: "i1", name: "Vanguard stocks and shares ISA", type: "Investment" })]}
      />,
    );
    const account = getByRole("link", { name: "Vanguard stocks and shares ISA" });
    expect(account.hasAttribute("data-focus-managed")).toBe(true);
    for (const name of dataListRowLink().split(" ")) {
      expect(account.classList.contains(name)).toBe(true);
    }
    expect(
      getByRole("link", { name: "See your ISA allowance" }).hasAttribute("data-focus-managed"),
    ).toBe(false);
  });

  test("links an ISA row to its allowance on the savings page", () => {
    const { getByRole } = customRender(
      <AccountsGroupList
        {...props}
        rows={[row({ id: "i1", name: "Vanguard stocks and shares ISA", type: "Investment" })]}
      />,
    );
    expect(getByRole("link", { name: "See your ISA allowance" }).getAttribute("href")).toBe(
      "/app/savings",
    );
  });

  test("shows the type under the name only when it differs from the name", () => {
    const { getByRole } = customRender(
      <AccountsGroupList
        {...props}
        rows={[
          row({ id: "a1", name: "Monzo current", type: "Current" }),
          row({ id: "a2", name: "Savings", type: "Savings" }),
        ]}
      />,
    );
    const own = getByRole("list", { name: "What you own" });
    const items = own.querySelectorAll("li");
    expect(items[0]?.textContent).toContain("Current account");
    expect(items[1]?.textContent).not.toContain("SavingsSavings");
    expect(items[1]?.textContent?.match(/Savings/g)?.length).toBe(1);
  });

  test("keeps rows beyond the first eight behind Show all", () => {
    const rows = Array.from({ length: 10 }, (_, i) => row({ id: `a${i}`, name: `Account ${i}` }));
    const { getByRole } = customRender(<AccountsGroupList {...props} rows={rows} />);
    expect(getByRole("button", { name: /Show all 10 accounts/ })).toBeDefined();
    expect(getByRole("list", { name: "What you own" }).querySelectorAll("li").length).toBe(8);
  });

  test("puts a left-out student loan in its own group with a footnote and no total", () => {
    const { getByText, getByTestId, getByRole, queryByText } = customRender(
      <AccountsGroupList
        {...props}
        leftOut={["studentLoan"]}
        rows={[row({ id: "s1", name: "SLC", type: "Student Loan" })]}
      />,
    );
    expect(getByRole("list", { name: "Not counted in net worth" }).textContent).toContain("SLC");
    expect(queryByText("What you owe")).toBeNull();
    expect(queryByText("Total you owe")).toBeNull();
    expect(
      getByText(
        "Repayments come out of your pay as you earn, and any balance left at the end of the repayment term is written off.",
      ),
    ).toBeDefined();
    expect(getByTestId("accounts-net-worth-basis").textContent).toBe(
      "Not counting your student loan. Change what counts",
    );
  });

  test("puts left-out property and mortgage in the not counted group", () => {
    const { getByRole } = customRender(
      <AccountsGroupList
        {...props}
        leftOut={["property", "mortgage"]}
        rows={[
          row({ id: "a1", name: "Monzo current", type: "Current" }),
          row({ id: "h1", name: "Home", type: "Property", balance: 250_000 }),
          row({ id: "m1", name: "Nationwide", type: "Mortgage", balance: 240_000 }),
        ]}
      />,
    );
    const notCounted = getByRole("list", { name: "Not counted in net worth" });
    expect(notCounted.textContent).toContain("Home");
    expect(notCounted.textContent).toContain("Nationwide");
    expect(getByRole("list", { name: "What you own" }).textContent).not.toContain("Home");
  });

  test("links to the net worth history and renders the afterNetWorth slot", () => {
    const { getByRole, getByTestId } = customRender(
      <AccountsGroupList
        {...props}
        afterNetWorth={
          <button id="slot" type="button">
            Slot
          </button>
        }
        rows={[row({})]}
      />,
    );
    expect(getByRole("link", { name: "See how it has changed" }).getAttribute("href")).toBe(
      "/app/accounts/history",
    );
    expect(getByTestId("slot")).toBeDefined();
  });

  test("the footnote follows the choice when the student loan counts", () => {
    const { getByText, getByRole } = customRender(
      <AccountsGroupList
        {...props}
        rows={[row({ id: "s1", name: "SLC", type: "Student Loan" })]}
      />,
    );
    expect(getByText(/Student loans are in this total and your net worth/)).toBeDefined();
    // The student loan row stays in the list with its balance.
    expect(getByRole("link", { name: "SLC" })).toBeDefined();
  });

  test("with no property, mortgage, student loan or pension account, there is no link to what counts", () => {
    const { queryByTestId, queryByRole } = customRender(
      <AccountsGroupList {...props} rows={[row({})]} />,
    );
    expect(queryByTestId("accounts-net-worth-basis")).toBeNull();
    expect(queryByRole("link", { name: "Change what counts" })).toBeNull();
  });

  test("with only a pension counted, net worth still links to what counts", () => {
    const { getByTestId } = customRender(
      <AccountsGroupList
        {...props}
        rows={[row({}), row({ id: "p1", name: "Workplace pension", type: "Pension" })]}
      />,
    );
    expect(getByTestId("accounts-net-worth-basis").textContent).toBe("Change what counts");
  });

  test("with nothing left out, net worth still links to what counts when a choice applies", () => {
    const { getByTestId } = customRender(
      <AccountsGroupList
        {...props}
        rows={[row({}), row({ id: "h1", name: "Home", type: "Property" })]}
      />,
    );
    const line = getByTestId("accounts-net-worth-basis");
    expect(line.textContent).toBe("Change what counts");
    expect(line.querySelector("a")?.getAttribute("href")).toBe(
      "/app/settings?tab=general#net-worth",
    );
  });

  test("marks joint accounts with Joint and their share percentage", () => {
    const { getByRole } = customRender(
      <AccountsGroupList
        {...props}
        rows={[
          row({
            id: "m1",
            name: "Home loan",
            type: "Mortgage",
            balance: 140_000,
            ownership: "joint",
            sharePercent: 50,
          }),
        ]}
      />,
    );
    const owe = getByRole("list", { name: "What you owe" });
    expect(owe.textContent).toContain("Mortgage · Joint, 50%");
  });

  test("shows a share that does not divide evenly to two decimals at most", () => {
    const { getByRole } = customRender(
      <AccountsGroupList
        {...props}
        rows={[
          row({
            id: "m1",
            name: "Home loan",
            type: "Mortgage",
            balance: 140_000,
            ownership: "joint",
            sharePercent: 33.333,
          }),
        ]}
      />,
    );
    expect(getByRole("list", { name: "What you owe" }).textContent).toContain(
      "Mortgage · Joint, 33.33%",
    );
  });

  test("puts an overdrawn current account under what you owe, as the amount owed", () => {
    const { getByRole } = customRender(
      <AccountsGroupList
        {...props}
        rows={[
          row({ id: "c1", name: "Everyday", type: "Current", balance: -200 }),
          row({ id: "v1", name: "Saver", type: "Saving", balance: 500 }),
        ]}
      />,
    );
    const owe = getByRole("list", { name: "What you owe" });
    const own = getByRole("list", { name: "What you own" });
    expect(owe.textContent).toContain("Everyday");
    expect(owe.textContent).toContain("£200");
    expect(owe.textContent).not.toContain("-");
    expect(own.textContent).not.toContain("Everyday");
  });

  test("an overdrawn savings account says its balance is below zero; an overdrawn current account does not (ruled 27 November 2026)", () => {
    const { getByRole, queryByTestId, getByTestId } = customRender(
      <AccountsGroupList
        {...props}
        rows={[
          row({ id: "c1", name: "Everyday", type: "Current", balance: -200 }),
          row({ id: "s1", name: "Rainy day", type: "Saving", balance: -150 }),
        ]}
      />,
    );
    const owe = getByRole("list", { name: "What you owe" });
    expect(owe.textContent).toContain("Rainy day");
    expect(owe.textContent).toContain("£150");
    expect(getByTestId("below-zero-s1").textContent).toBe(
      "This balance is below zero. Check the amount or the account type.",
    );
    expect(queryByTestId("below-zero-c1")).toBeNull();
    // Read with the row's link, as mobile reads it in the row's label.
    expect(getByRole("link", { name: "Rainy day" }).getAttribute("aria-describedby")).toBe(
      "below-zero-s1",
    );
    expect(getByRole("link", { name: "Everyday" }).getAttribute("aria-describedby")).toBeNull();
  });

  test("makes the entire account row clickable via stretched link while keeping ISA link above it", () => {
    const { getByRole } = customRender(
      <AccountsGroupList {...props} rows={[row({ id: "i1", name: "Cash ISA", type: "Saving" })]} />,
    );
    const accountAnchor = getByRole("link", { name: "Cash ISA" });
    expect(accountAnchor.getAttribute("href")).toBe("/app/accounts/i1");
    expect(accountAnchor.className).toContain("inset_0");
    const isaAnchor = getByRole("link", { name: "See your ISA allowance" });
    expect(isaAnchor.getAttribute("href")).toBe("/app/savings");
    expect(isaAnchor.className).toContain("z_1");
  });

  test("hides the home value notice when a Property account is listed (P41)", () => {
    const { queryByText } = customRender(
      <AccountsGroupList
        {...props}
        leftOut={["homeValueMissing"]}
        rows={[
          row({ id: "h1", name: "Home", type: "Property", balance: 240_000 }),
          row({ id: "m1", name: "BTL mortgage", type: "Mortgage", balance: 150_000 }),
        ]}
      />,
    );
    expect(queryByText(/mortgaged property is not counted/)).toBeNull();
  });

  test("hides the home value notice when the profile has a home value (P41)", () => {
    const { queryByText } = customRender(
      <AccountsGroupList
        {...props}
        leftOut={["homeValueMissing"]}
        profileHomeValue={240_000}
        rows={[row({ id: "m1", name: "Nationwide", type: "Mortgage", balance: 150_000 })]}
      />,
    );
    expect(queryByText(/mortgaged property is not counted/)).toBeNull();
  });

  test("shows the home value notice with no Property account and no profile value (P41)", () => {
    const { getByText } = customRender(
      <AccountsGroupList
        {...props}
        leftOut={["homeValueMissing"]}
        rows={[row({ id: "m1", name: "Nationwide", type: "Mortgage", balance: 150_000 })]}
      />,
    );
    expect(getByText(/mortgaged property is not counted/)).toBeDefined();
  });

  test("gives both net worth links the same inline link style (P34)", () => {
    const { getByRole } = customRender(
      <AccountsGroupList
        {...props}
        rows={[row({ id: "h1", name: "Home", type: "Property", balance: 240_000 })]}
      />,
    );
    const history = getByRole("link", { name: "See how it has changed" });
    const counts = getByRole("link", { name: "Change what counts" });
    expect(history.className).toContain("td_underline");
    expect(counts.className).toContain("td_underline");
    // Not a padded Button: it starts on the text edge like its sibling.
    expect(history.className).not.toMatch(/\bpy_/);
  });

  test("wires FigureWorking for net worth, total you own and total you owe", () => {
    const { getByRole } = customRender(
      <AccountsGroupList
        {...props}
        netWorth={1500}
        rows={[
          row({ id: "a1", name: "Monzo current", type: "Current", balance: 1500 }),
          row({ id: "a2", name: "Easy Saver", type: "Saving", balance: 500 }),
          row({ id: "d1", name: "Barclaycard", type: "Credit Card", balance: -300 }),
          row({ id: "d2", name: "Car loan", type: "Loan", balance: -200 }),
        ]}
        totalOwe={500}
        totalOwn={2000}
        workings={{
          netWorth: {
            kind: "sum",
            figureLabel: "net worth",
            parts: [
              { labelKey: "own", label: "what you own", sign: "+", amount: 2000 },
              { labelKey: "owe", label: "what you owe", sign: "-", amount: 500 },
            ],
            total: 1500,
          },
          totalAssets: {
            kind: "sum",
            figureLabel: "total you own",
            parts: [
              { labelKey: "a1", label: "Monzo current", sign: "+", amount: 1500 },
              { labelKey: "a2", label: "Easy Saver", sign: "+", amount: 500 },
            ],
            total: 2000,
          },
          totalLiabilities: {
            kind: "sum",
            figureLabel: "total you owe",
            parts: [
              { labelKey: "d1", label: "Barclaycard", sign: "+", amount: 300 },
              { labelKey: "d2", label: "Car loan", sign: "+", amount: 200 },
            ],
            total: 500,
          },
        }}
      />,
    );
    expect(getByRole("button", { name: "How net worth is worked out" })).toBeDefined();
    expect(getByRole("button", { name: "How total you own is worked out" })).toBeDefined();
    expect(getByRole("button", { name: "How total you owe is worked out" })).toBeDefined();
  });
});

describe("<AccountsGroupList /> by country", () => {
  test("links an ISA to its allowance in the UK only", () => {
    const rows = [row({ name: "Cash ISA", type: "Saving", accountSubtype: "cash_isa" })];
    const uk = customRender(<AccountsGroupList {...props} rows={rows} />);
    expect(uk.queryByText("See your ISA allowance")).not.toBeNull();
    uk.unmount();
    const abroad = customRender(<AccountsGroupList {...props} rows={rows} />, {
      wrapper: OutsideUk,
    });
    expect(abroad.queryByText("See your ISA allowance")).toBeNull();
    expect(abroad.getByText("Cash ISA")).toBeDefined();
  });

  test("a kept student loan has no word of UK repayment rules elsewhere", () => {
    const rows = [row({ name: "Loan", type: "Student Loan", balance: -9000 })];
    const abroad = customRender(<AccountsGroupList {...props} rows={rows} />, {
      wrapper: OutsideUk,
    });
    expect(abroad.getByText("Student loans are in this total and your net worth.")).toBeDefined();
    expect(abroad.queryByText(/Repayments come out of your pay/)).toBeNull();
  });

  test("lists a child's accounts apart from what you own, with their own total and no ISA link", () => {
    const { getByRole, getByTestId, queryByText } = customRender(
      <AccountsGroupList
        {...props}
        leftOut={["childSavings"]}
        rows={[
          row({ id: "a1", name: "Monzo current", balance: 2000 }),
          row({ id: "c1", name: "Junior ISA", type: "Saving", balance: 1500, childMoney: true }),
          row({ id: "c2", name: "Fund", type: "Investment", balance: 500, childMoney: true }),
        ]}
      />,
    );
    const names = (list: string) =>
      within(getByRole("list", { name: list }))
        .getAllByRole("link")
        .map((link) => link.textContent);
    expect(names("What you own")).toEqual(["Monzo current"]);
    expect(names("Children's savings")).toEqual(["Junior ISA", "Fund"]);
    // 1,500 + 500.
    expect(getByTestId("accounts-total-children").textContent).toBe("£2,000");
    // The allowance is the person's own, so a child's ISA never links to it.
    expect(queryByText("See your ISA allowance")).toBeNull();
    expect(queryByText("Not counted in net worth")).toBeNull();
  });
});
