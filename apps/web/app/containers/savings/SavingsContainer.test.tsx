import type { FeatureKey } from "@flump/api-contract";
import { SUMMARY } from "@flump/copy/savings";
import { expectPageRules } from "@repo/ui/testing";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

const mockNavigate = vi.hoisted(() => vi.fn());
const mockSubmit = vi.hoisted(() => vi.fn());

/** Realistic filled fixture: £21,000 at 4%, £300 a month (of which £200 into an ISA). */
const FILLED = [
  {
    id: "acc-1",
    name: "Easy access saver",
    type: "Saving",
    balance: 9000,
    interestRate: 4,
    monthlyContribution: 100,
  },
  {
    id: "acc-2",
    name: "Cash ISA",
    type: "Saving",
    balance: 12_000,
    interestRate: 4,
    monthlyContribution: 200,
  },
];

const loader = vi.hoisted(() => ({
  accounts: [] as Array<unknown>,
  accountDetails: [] as Array<unknown>,
  /** Loader fields to send as they are, in place of the ones built from the picture. */
  overrides: {} as Record<string, unknown>,
}));

interface MockProfile {
  setupChecklistCompletedSteps: Array<string>;
  enabledPages?: Array<string>;
}

/** The profile `useUserProfile` returns; tests set `enabledPages`. */
const mockProfile = vi.hoisted(() => {
  const current: MockProfile = { setupChecklistCompletedSteps: [] };
  return { current };
});

const search = vi.hoisted(() => ({ params: new URLSearchParams(), set: vi.fn() }));

vi.mock("react-router", async () => {
  // The loader sends the shared picture's savings figures (audit slice 3); built here the same
  // way from the same accounts.
  const { buildWorkspacePicture } = await vi.importActual<
    typeof import("~/utils/financialPicture")
  >("~/utils/financialPicture");
  return {
    // The add deep link (?add=1, useAddParam) reads the address; tests set `search.params`.
    useSearchParams: () => [search.params, search.set],
    useInRouterContext: () => false,
    useLoaderData: () => {
      const picture = buildWorkspacePicture({ accounts: loader.accounts as never });
      return {
        accounts: loader.accounts,
        accountDetails: loader.accountDetails,
        budgetEntries: [],
        userProfile: { setupChecklistCompletedSteps: [] },
        savingsBalance: picture.savings.balance,
        savingsBalanceWorking: picture.savings.working,
        isaAllowanceUsed: picture.isaAllowanceUsed,
        isaAllowanceWorking: picture.isaAllowanceWorking,
        ...loader.overrides,
      };
    },
    useNavigate: () => mockNavigate,
    useFetcher: () => ({ submit: mockSubmit, state: "idle", data: null }),
    Link: ({ to, children, ...rest }: any) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
  };
});

vi.mock("~/hooks/useUserProfile", async (importOriginal) => {
  const actual = await importOriginal<typeof import("~/hooks/useUserProfile")>();
  return {
    ...actual,
    useUserProfile: () => ({
      profile: mockProfile.current,
      setProfile: vi.fn(),
      markChecklistStep: vi.fn().mockResolvedValue({}),
    }),
  };
});

vi.mock("recharts", async () => {
  const actual: any = await vi.importActual("recharts");
  return {
    ...actual,
    ResponsiveContainer: ({ children }: any) => (
      <div style={{ width: 500, height: 300 }}>{children}</div>
    ),
  };
});

import { selectTaxAllowances, withFullStop } from "@flump/finance-engine";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { OutsideUk } from "~/testUtils/outsideUk";
import SavingsContainer from "./SavingsContainer";

const zone = () => screen.getByRole("region", { name: "Estimate a change" });

/** The disclosure button: the zone sits closed below saved figures. */
const modelToggle = () => screen.getByRole("button", { name: "Show estimate: grow your savings" });
const openModel = () => fireEvent.click(modelToggle());

/** The saved facts: hero plus KPI strip. */
const savedFacts = () =>
  [
    screen.getByTestId("hero-figure").textContent,
    screen.getByText("Saved each month").closest("[data-kpi-card]")?.textContent,
  ].join("|");

const allowancesPanel = () => screen.queryByRole("heading", { name: "Your tax allowances" });

describe("SavingsContainer", () => {
  afterEach(() => {
    loader.accounts = FILLED;
    loader.accountDetails = [];
    loader.overrides = {};
    mockProfile.current = { setupChecklistCompletedSteps: [] };
    mockSubmit.mockClear();
  });
  loader.accounts = FILLED;

  it("shows the h1, one hero and up to 3 real KPIs, and keeps the page rules", () => {
    const { container } = render(<SavingsContainer />);
    expect(screen.getByRole("heading", { level: 1, name: "Your savings" })).toBeDefined();
    // Owner, 20 December 2026 (S2): the subtitle.
    expect(
      screen.getByText("Your balances, history, what you save each month and how it could grow."),
    ).toBeDefined();
    expect(screen.getByTestId("hero-figure").textContent).toContain("£21,000");
    expect(screen.getByText("Saved each month")).toBeDefined();
    // Interest in pounds, split by ISA status, replaces a blended rate.
    expect(screen.getByText("Interest earned over the next year")).toBeDefined();
    // S4: no captions under the strip's cards.
    expect(container.textContent).not.toContain("ISA interest is tax-free");
    expect(container.textContent).not.toContain("Across your accounts");
    expect(container.textContent).not.toContain("since 6 April");
    // S5: no "Select edit" line under Your accounts.
    expect(container.textContent).not.toContain("Select edit on an account");
    expect(screen.queryByText("Average rate")).toBeNull();
    // No page icon in the header: it went with the redesign (G10, the orbs took its place).
    expect(container.querySelectorAll("svg[data-scene]")).toHaveLength(0);
    expect(container.querySelector("[data-testid=page-header-illustration]")).toBeNull();
    expect(screen.getByText("Paid into ISAs this tax year")).toBeDefined();
    // The allowance is shown once, as the KPI: no second ISA bar in the accounts card.
    expect(screen.queryByTestId("isa-allowance")).toBeNull();
    expect(container.textContent).not.toContain("unused");
    expect(screen.queryByText("Weighted by balance (AER)")).toBeNull();
    expect(screen.queryByText("Where you stand")).toBeNull();
    expect(screen.queryByText("Milestones")).toBeNull();
    // Closed, nothing is projected, so no notice is needed yet.
    expectPageRules(container, { maxFigures: 12, maxNotSet: 0, projectionNotices: 0 });
    openModel();
    expect(screen.getAllByRole("region", { name: "Estimate a change" })).toHaveLength(1);
    expectPageRules(container, { maxFigures: 12, maxNotSet: 0, projectionNotices: 1 });
  });

  it("puts the one notice in the zone footer, below the h1", () => {
    render(<SavingsContainer />);
    openModel();
    const notes = screen.getAllByRole("note", { name: "Guidance, not advice" });
    expect(notes).toHaveLength(1);
    expect(screen.getByTestId("forecast-footer").contains(notes[0] as Node)).toBe(true);
  });

  it("starts the model closed below saved figures, and opens it from a named toggle", () => {
    render(<SavingsContainer />);
    const toggle = modelToggle();
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByText(/^Starting from your savings of/)).toBeDefined();
    expect(screen.queryByRole("slider")).toBeNull();
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(zone()).toBeDefined();
    expect(screen.getAllByRole("slider").length).toBeGreaterThan(0);
  });

  it("has no slider outside the scenario zone", () => {
    render(<SavingsContainer />);
    openModel();
    for (const slider of screen.getAllByRole("slider")) {
      expect(zone().contains(slider)).toBe(true);
    }
  });

  it("never shows a £0 or 0.00% KPI when monthly amounts and rates are not set", () => {
    loader.accounts = [{ id: "a", name: "Saver", type: "Saving", balance: 5000 }];
    const { container } = render(<SavingsContainer />);
    openModel();
    expect(screen.getByText(/Add what you save each month and your interest rates/)).toBeDefined();
    expect(screen.queryByText("Saved each month")).toBeNull();
    expect(container.textContent).not.toContain("0.00%");
    // £0 a month and no rate: no chart, a prompt instead (P10.6).
    expect(screen.queryByTestId("savings-forecast-outcome")).toBeNull();
    expect(
      screen.getAllByText(
        "Add a monthly amount or an interest rate to see how your savings could grow.",
      ).length,
    ).toBeGreaterThan(0);
    expectPageRules(container, { maxFigures: 12, projectionNotices: 1 });
  });

  it("counts a joint account's balance, monthly saving and interest all at the user's share", () => {
    // 50% joint: whole balance £10,000 and whole saving £200 a month, at 5% AER.
    //   Balance at share: 10,000 × 0.5 = £5,000. Saved each month at share: 200 × 0.5 = £100.
    //   Interest: 5,000 × 0.05 = £250, plus £100 a month for 12 months at
    //   r = 1.05^(1/12) − 1 ≈ 0.0040741: 100 × (0.05 / r) − 1,200 ≈ 1,227.26 − 1,200 = £27.26.
    //   Total ≈ £277.26, shown as £277.
    loader.accounts = [
      {
        id: "joint",
        name: "Joint saver",
        type: "Saving",
        accountSubtype: "easy_access",
        balance: 10_000,
        interestRate: 5,
        monthlyContribution: 200,
        ownership: "joint",
        sharePercent: 50,
      },
    ];
    render(<SavingsContainer />);
    expect(screen.getByTestId("hero-figure").textContent).toContain("£5,000");
    expect(screen.getByText("Saved each month").closest("[data-kpi-card]")?.textContent).toContain(
      "£100",
    );
    expect(
      screen.getByText(SUMMARY.interestEarned).closest("[data-kpi-card]")?.textContent,
    ).toContain("£277");
  });

  it("shows only the header and one empty state with no accounts", () => {
    loader.accounts = [];
    const { container } = render(<SavingsContainer />);
    expect(screen.getByText("No savings accounts yet")).toBeDefined();
    // No illustration in view: the page icon went with the redesign (G10, the orbs took its
    // place), and the empty state still draws none.
    expect(container.querySelectorAll("svg[data-scene]")).toHaveLength(0);
    expect(container.querySelector("[data-testid=page-header-illustration]")).toBeNull();
    expect(screen.queryByRole("region", { name: "Estimate a change" })).toBeNull();
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.queryByTestId("hero-figure")).toBeNull();
    expectPageRules(container, { maxFigures: 0, maxNotSet: 0, projectionNotices: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Add an account" }));
    expect(screen.getByRole("dialog", { name: "Add a savings account" })).toBeDefined();
  });

  it("redirects the old #takehome link to the Take-home pay page", () => {
    window.location.hash = "#takehome";
    mockNavigate.mockClear();
    render(<SavingsContainer />);
    expect(mockNavigate).toHaveBeenCalledWith("/app/take-home", { replace: true });
    window.location.hash = "";
  });

  it("ends the illustration summary with one full stop", () => {
    // forecastOutcomeText has none ("£12,000 in 5 years"); depositOutcomeText may ("... target.").
    expect(withFullStop("£12,000 in 5 years")).toBe("£12,000 in 5 years.");
    expect(withFullStop("Your starting amount already meets this target.")).toBe(
      "Your starting amount already meets this target.",
    );
  });

  describe("saved versus scenario", () => {
    it("moving the forecast inputs never changes the hero, the KPIs or saved data", () => {
      const setItem = vi.spyOn(Storage.prototype, "setItem");
      render(<SavingsContainer />);
      openModel();
      const before = savedFacts();
      const outcomeBefore = screen.getByTestId("savings-forecast-outcome").textContent;

      fireEvent.change(screen.getByLabelText("Rate (AER)"), {
        target: { value: "6" },
      });
      fireEvent.change(screen.getByLabelText("Years ahead"), {
        target: { value: "12" },
      });
      fireEvent.change(screen.getByLabelText("Monthly amount input"), { target: { value: "800" } });
      fireEvent.click(screen.getByRole("button", { name: /Goal and inflation options/ }));
      fireEvent.click(screen.getByLabelText("Show in today's money"));

      expect(screen.getByTestId("savings-forecast-outcome").textContent).not.toBe(outcomeBefore);
      expect(savedFacts()).toBe(before);
      expect(mockSubmit).not.toHaveBeenCalled();
      expect(setItem).not.toHaveBeenCalled();
      expect(mockNavigate).not.toHaveBeenCalledWith(expect.stringContaining("?"));

      const reset = screen.getByRole("button", { name: "Reset to saved figures" });
      expect(reset.hasAttribute("disabled")).toBe(false);
      fireEvent.click(reset);
      expect(screen.getByTestId("savings-forecast-outcome").textContent).toBe(outcomeBefore);
      setItem.mockRestore();
    });

    it("models a target in the second tool, seeded from saved figures, and never saves it", () => {
      render(<SavingsContainer />);
      openModel();
      const tab = screen.getByRole("tab", { name: "Time to a target" });
      fireEvent.pointerDown(tab, { button: 0 });
      fireEvent.keyDown(tab, { key: "Enter", code: "Enter" });
      fireEvent.mouseDown(tab);
      // The tool opens on a default target (the next round £5,000 above the saved total).
      const target = screen.getByLabelText("Target amount input");
      expect(screen.getByLabelText("Target amount").getAttribute("aria-valuenow")).toBe("25000");
      expect(screen.getByTestId("deposit-timeline-outcome").textContent).not.toBe(
        "Enter a target amount to see an estimate.",
      );
      expect(screen.getByLabelText("Monthly saving").getAttribute("aria-valuenow")).toMatch(/300/);
      // £21,000 at 4% AER with £300 a month, interest added monthly at r = 1.04^(1/12) - 1 =
      // 0.0032737: the balance after n months is (21,000 + 300 / r) x (1 + r)^n - 300 / r =
      // 112,638.32 x 1.0032737^n - 91,638.32. n = 26: £30,990.27 (short); n = 27: £31,391.72.
      // So 27 months, 2 years 3 months (without interest it was 10,000 / 300 = 34 months).
      fireEvent.change(target, { target: { value: "31000" } });
      expect(screen.getByTestId("deposit-timeline-outcome").textContent).toBe("2 years 3 months");
      // S7: the label no longer says "not counting interest"; the rate is stated beside it.
      expect(screen.getByText("Time to your target")).toBeDefined();
      expect(screen.queryByText(/not counting interest/)).toBeNull();
      expect(
        screen.getByText("Still to save: £10,000. Includes interest at 4% a year."),
      ).toBeDefined();
      expect(screen.getByRole("button", { name: "About Time to your target" })).toBeDefined();
      expect(mockSubmit).not.toHaveBeenCalled();
    });
  });

  describe("which accounts count and what the page shows", () => {
    /** The one-line summary the closed zone shows. */
    const summaryText = () =>
      document.querySelector('[data-testid="scenario-zone-summary"]')?.textContent ?? "";
    const selectTab = (name: string) => {
      const tab = screen.getByRole("tab", { name });
      fireEvent.pointerDown(tab, { button: 0 });
      fireEvent.keyDown(tab, { key: "Enter", code: "Enter" });
      fireEvent.mouseDown(tab);
      return tab;
    };

    it("counts an investment account as savings, so the page is not empty", () => {
      loader.accounts = [
        { id: "inv", name: "Stocks and Shares ISA", type: "Investment", balance: 8000 },
      ];
      render(<SavingsContainer />);
      expect(screen.queryByText("No savings accounts yet")).toBeNull();
      expect(screen.getByTestId("hero-figure").textContent).toContain("£8,000");
      expect(screen.getAllByText("Stocks and Shares ISA").length).toBeGreaterThan(0);
    });

    it("leaves a current account off the savings page", () => {
      loader.accounts = [
        ...FILLED,
        { id: "cur", name: "Everyday current account", type: "Current", balance: 1500 },
      ];
      const { container } = render(<SavingsContainer />);
      expect(container.textContent).not.toContain("Everyday current account");
    });

    it("has no recorded returns section, even with an investment's monthly rows (S6)", () => {
      loader.accounts = [
        { id: "inv", name: "Stocks and Shares ISA", type: "Investment", balance: 1020 },
      ];
      loader.accountDetails = [
        { accountId: "inv", year: 2026, month: 1, value: 1000 },
        { accountId: "inv", year: 2026, month: 2, value: 1010 },
        { accountId: "inv", year: 2026, month: 3, value: 1020.1 },
      ];
      const { container } = render(<SavingsContainer />);
      expect(container.querySelector("#investment-returns")).toBeNull();
      expect(container.textContent).not.toContain("Estimated return from your recorded balances");
      expect(screen.queryByText("Overall, over 2 months")).toBeNull();
    });

    it("says Budget's breathing room under the figures and links to it (owner answer 2C)", () => {
      loader.overrides = { breathingRoomMonths: 33 };
      render(<SavingsContainer />);
      const line = screen.getByTestId("savings-breathing-room");
      // 33 months is 2 years 9 months, as Budget words it.
      expect(line.textContent).toContain("Breathing room: about 2 years 9 months.");
      expect(
        screen.getByRole("link", { name: "See how long your money lasts" }).getAttribute("href"),
      ).toBe("/app/budget#breathing-room");
      // After the hero and its cards, before the accounts list.
      const hero = screen.getByTestId("hero-figure");
      expect(hero.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
    });

    it("shows no breathing room line while Budget is turned off", () => {
      loader.overrides = { breathingRoomMonths: 33 };
      mockProfile.current = { setupChecklistCompletedSteps: [], enabledPages: ["savings"] };
      render(<SavingsContainer />);
      expect(screen.queryByTestId("savings-breathing-room")).toBeNull();
    });

    it("shows no breathing room line while Budget's rollout area is closed", () => {
      loader.overrides = { breathingRoomMonths: 33 };
      render(
        <RolloutFeaturesContext.Provider value={["savings"]}>
          <SavingsContainer />
        </RolloutFeaturesContext.Provider>,
      );
      expect(screen.queryByTestId("savings-breathing-room")).toBeNull();
    });

    it("shows no breathing room line while the loader has none", () => {
      render(<SavingsContainer />);
      expect(screen.queryByTestId("savings-breathing-room")).toBeNull();
    });

    it("shows the ISA allowance used that the loader sends", () => {
      loader.overrides = { isaAllowanceUsed: 2400 };
      render(<SavingsContainer />);
      const card = screen.getByText("Paid into ISAs this tax year").closest("[data-kpi-card]");
      expect(card?.textContent).toContain("£2,400");
    });

    describe("your tax allowances", () => {
      const allowances = selectTaxAllowances({
        accounts: FILLED,
        closedAccounts: [],
        facts: {},
        records: [],
        today: new Date("2026-12-22T12:00:00Z"),
      });
      const show = (features: ReadonlyArray<FeatureKey> | null) => {
        loader.overrides = { taxAllowances: allowances };
        return (
          <RolloutFeaturesContext.Provider value={features}>
            <SavingsContainer />
          </RolloutFeaturesContext.Provider>
        );
      };

      it("shows once its area is open, after the accounts, and takes the ISA figure's place", () => {
        render(show(["savings", "allowances"]));
        // In page order: the accounts, the allowances, then the goals.
        const headings = screen.getAllByRole("heading").map((heading) => heading.textContent);
        const order = ["Your accounts", "Your tax allowances", "Your goals"];
        expect(headings.filter((name) => order.includes(name))).toEqual(order);
        // 200 x 9 months from April to December.
        expect(screen.getByText("£1,800 of £20,000")).toBeDefined();
        expect(screen.queryByText("Paid into ISAs this tax year")).toBeNull();
      });

      it("stays hidden while its area is closed or the flags are not known", () => {
        for (const features of [["savings"] satisfies Array<FeatureKey>, null]) {
          const { unmount } = render(show(features));
          expect(allowancesPanel()).toBeNull();
          expect(screen.getByText("Paid into ISAs this tax year")).toBeDefined();
          unmount();
        }
      });

      it("never shows outside the UK", () => {
        render(<OutsideUk>{show(["savings", "allowances"])}</OutsideUk>);
        expect(allowancesPanel()).toBeNull();
      });
    });

    it("follows the loader when an account is added, in the figures and the model's starting point", async () => {
      const { rerender } = render(<SavingsContainer />);
      expect(screen.getByTestId("hero-figure").textContent).toContain("£21,000");
      loader.accounts = [
        ...FILLED,
        {
          id: "acc-3",
          name: "Regular saver",
          type: "Saving",
          balance: 6000,
          interestRate: 4,
          monthlyContribution: 100,
        },
      ];
      rerender(<SavingsContainer />);
      // 9,000 + 12,000 + 6,000 = £27,000; 100 + 200 + 100 = £400 a month.
      // The saved figure fades before it swaps (STYLE-GUIDE 11.1).
      await waitFor(() =>
        expect(screen.getByTestId("hero-figure").textContent).toContain("£27,000"),
      );
      expect(screen.getAllByText("Regular saver").length).toBeGreaterThan(0);
      openModel();
      expect(screen.getByLabelText("Monthly amount").getAttribute("aria-valuenow")).toMatch(/400/);
      selectTab("Time to a target");
      // The default target is the next round £5,000 above £27,000: (floor(27,000 / 5,000) + 1)
      // x 5,000 = £30,000.
      expect(screen.getByLabelText("Target amount").getAttribute("aria-valuenow")).toBe("30000");
      expect(screen.getByLabelText("Monthly saving").getAttribute("aria-valuenow")).toMatch(/400/);
    });

    it("seeds the forecast rate with the balance-weighted rate, to one decimal place", () => {
      // £9,000 at 4% and £12,000 at 5%: (360 + 600) / 21,000 = 4.571...%, shown as 4.6%.
      loader.accounts = [
        { ...FILLED[0], interestRate: 4 },
        { ...FILLED[1], interestRate: 5 },
      ];
      render(<SavingsContainer />);
      openModel();
      expect((screen.getByLabelText("Rate (AER)") as HTMLInputElement).value).toBe("4.6");
    });

    it("starts the forecast in future money, not today's money", () => {
      render(<SavingsContainer />);
      openModel();
      fireEvent.click(screen.getByRole("button", { name: /Goal and inflation options/ }));
      expect((screen.getByLabelText("Show in today's money") as HTMLInputElement).checked).toBe(
        false,
      );
    });

    it("is the #forecast anchor that the old Forecast page links to", () => {
      const { container } = render(<SavingsContainer />);
      const anchor = container.querySelector("#forecast");
      expect(anchor?.getAttribute("data-testid")).toBe("scenario-zone");
      expect(anchor?.textContent).toContain("Show estimate: grow your savings");
    });

    it("sums up the closed model with the saved total and the monthly amount going in", () => {
      render(<SavingsContainer />);
      const summary = summaryText();
      expect(summary).toContain("£21,000");
      expect(summary).toContain("£300 a month going in");
    });

    it("leaves the monthly amount out of the summary when nothing is saved each month", () => {
      loader.accounts = [{ id: "a", name: "Saver", type: "Saving", balance: 5000 }];
      render(<SavingsContainer />);
      const summary = summaryText();
      expect(summary).toContain("£5,000");
      expect(summary).not.toContain("a month going in");
    });

    it("sums up the outcome of the tool in view once closed, and switches tab when asked", () => {
      const hide = () => fireEvent.click(screen.getByRole("button", { name: "Hide estimate" }));
      render(<SavingsContainer />);
      openModel();
      fireEvent.change(screen.getByLabelText("Monthly amount input"), { target: { value: "800" } });
      hide();
      expect(summaryText()).toMatch(/^Your illustration: ~£[\d,]+ in 5 years/);

      openModel();
      const tab = selectTab("Time to a target");
      expect(tab.getAttribute("aria-selected")).toBe("true");
      hide();
      // The target tool is untouched, so the summary is the saved starting point again.
      expect(summaryText()).toMatch(/^Starting from your savings of £21,000/);

      openModel();
      fireEvent.change(screen.getByLabelText("Target amount input"), {
        target: { value: "31000" },
      });
      hide();
      // With 4% interest added monthly, 27 months (worked above): 2 years 3 months.
      expect(summaryText()).toMatch(/^Your illustration: .*2 years 3 months/);
    });

    it("resets the model without touching the address", () => {
      render(<SavingsContainer />);
      openModel();
      mockNavigate.mockClear();
      fireEvent.change(screen.getByLabelText("Monthly amount input"), { target: { value: "800" } });
      fireEvent.click(screen.getByRole("button", { name: "Reset to saved figures" }));
      expect(screen.getByLabelText("Monthly amount").getAttribute("aria-valuenow")).toMatch(/300/);
      expect(mockNavigate).not.toHaveBeenCalled();
    });

    it("resets the target tool to the saved figures too", () => {
      render(<SavingsContainer />);
      openModel();
      selectTab("Time to a target");
      const target = () => screen.getByLabelText("Target amount");
      fireEvent.change(screen.getByLabelText("Target amount input"), {
        target: { value: "31000" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Reset to saved figures" }));
      // The default target for £21,000 saved: (floor(21,000 / 5,000) + 1) x 5,000 = £25,000.
      expect(target().getAttribute("aria-valuenow")).toBe("25000");
    });

    it("does not leave the page on load without the old #takehome link", () => {
      mockNavigate.mockClear();
      render(<SavingsContainer />);
      expect(mockNavigate).not.toHaveBeenCalled();
    });

    it("puts Add account on Your accounts from md, and none in the header", () => {
      render(<SavingsContainer />);
      const inSection = within(screen.getByTestId("savings-accounts-header")).getByRole("button", {
        name: "Add account",
      });
      expect(inSection.id).toBe("savings-add-account");
      expect(inSection.getAttribute("data-variant")).toBe("primary");
      expect(inSection.closest("[data-shown-at]")?.getAttribute("data-shown-at")).toBe("md-up");
      // Below md the phone quick actions menu has it: the page draws no copy of its own.
      expect(screen.queryByTestId("savings-add-account-phone")).toBeNull();
      expect(screen.getAllByRole("button", { name: "Add account" })).toHaveLength(1);
    });

    it("opens the add account dialog from the ?add=1 deep link", () => {
      search.params = new URLSearchParams("add=1");
      try {
        render(<SavingsContainer />);
        expect(screen.getByRole("dialog", { name: "Add a savings account" })).toBeDefined();
        expect(search.set).toHaveBeenCalledTimes(1);
      } finally {
        search.params = new URLSearchParams();
      }
    });

    it("opens and closes the add account dialog from the section button", () => {
      render(<SavingsContainer />);
      fireEvent.click(screen.getByTestId("savings-add-account"));
      const dialog = screen.getByRole("dialog", { name: "Add a savings account" });
      fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
      expect(screen.queryByRole("dialog", { name: "Add a savings account" })).toBeNull();
    });
  });

  it("shows the stale-rates banner when the calendar is past the latest supported tax year", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2028-06-01T12:00:00Z"));
    try {
      render(<SavingsContainer />);
      expect(screen.getByText(/Using 2027\/28 rates/)).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows the provisional-rates banner during a provisional tax year", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-06-01T12:00:00Z"));
    try {
      render(<SavingsContainer />);
      expect(
        screen.getByText(/2027\/28 rates are provisional: announced but not yet confirmed\./)
          .textContent,
      ).toBe("2027/28 rates are provisional: announced but not yet confirmed. Figures may change.");
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not fall back to recomputing total savings working in the browser when the loader omits it", () => {
    loader.accounts = FILLED;
    loader.overrides = { savingsBalanceWorking: null };
    try {
      render(<SavingsContainer />);
      expect(screen.queryByRole("button", { name: "How total savings is worked out" })).toBeNull();
    } finally {
      loader.accounts = [];
      loader.overrides = {};
    }
  });
});

describe("SavingsContainer outside the UK", () => {
  it("keeps the figures, with no ISA card", () => {
    loader.accounts = FILLED;
    render(<SavingsContainer />, { wrapper: OutsideUk });
    expect(screen.getByTestId("hero-figure").textContent).toContain("£21,000");
    expect(screen.getByText("Saved each month")).toBeDefined();
    expect(screen.queryByText("Paid into ISAs this tax year")).toBeNull();
    openModel();
    expect(screen.queryByRole("link", { name: "See mortgage estimates" })).toBeNull();
  });
});

describe("children's savings", () => {
  const CHILDS = { id: "c1", name: "For Sam", type: "Saving", balance: 2000, childMoney: true };

  afterEach(() => {
    loader.accounts = [];
  });

  it("shows a child's account apart, in none of the page's figures", () => {
    loader.accounts = [...FILLED, CHILDS];
    const { container } = render(<SavingsContainer />);
    // 9,000 + 12,000, without the child's 2,000 (£23,000 with it).
    expect(container.textContent).toContain("£21,000");
    expect(container.textContent).not.toContain("£23,000");
    expect(screen.getByRole("list", { name: "Children's savings" }).textContent).toContain(
      "For Sam",
    );
    expect(
      screen.getByRole("list", { name: "Savings and investment accounts" }).textContent,
    ).not.toContain("For Sam");
  });

  it("with only a child's account shows its list, never the empty page or a total of £0", () => {
    loader.accounts = [CHILDS];
    render(<SavingsContainer />);
    expect(screen.getByRole("list", { name: "Children's savings" })).toBeDefined();
    expect(screen.queryByText("No savings accounts yet")).toBeNull();
    expect(screen.queryByText(SUMMARY.total)).toBeNull();
    expect(screen.queryByRole("region", { name: "Estimate a change" })).toBeNull();
    expect(screen.getAllByRole("button", { name: "Add account" }).length).toBeGreaterThan(0);
  });
});
