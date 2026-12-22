import { selectPayPage } from "@flump/finance-engine";
import { findFigures } from "@repo/ui/testing";
import { fireEvent, within } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { DEFAULT_PROFILE } from "~/hooks/useUserProfile";
import type { UserProfile } from "~/hooks/useUserProfile";
import { withRootLoader } from "~/test/rootLoaderRouter";
import customRender from "~/testUtils/customRender";
import type { RolloutFeatures } from "~/utils/rollout";
import { TakeHomeCalculator } from "./TakeHomeCalculator";

// The real router: the saved profile is the root loader's (audit slice 8), and links render as links.
vi.mock("react-router", async () => await vi.importActual("react-router"));

// A pass-through, so a test can stand in for the engine's result and prove the page reads it.
vi.mock("@flump/finance-engine", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@flump/finance-engine")>();
  return { ...actual, selectPayPage: vi.fn(actual.selectPayPage) };
});

const SAVED: Partial<UserProfile> = {
  employmentType: "employed",
  pensionPercent: 5,
  isSalarySacrifice: false,
};

/** The saved profile, from the root loader's data (audit slice 8). */
const withProfile = (overrides: Partial<UserProfile> = {}) => ({
  wrapper: withRootLoader({ userProfile: { ...DEFAULT_PROFILE, ...SAVED, ...overrides } }),
});

const hero = (container: HTMLElement) => container.querySelector('[data-tone="hero"]');

describe("<TakeHomeCalculator /> saved figures", () => {
  afterEach(() => vi.useRealTimers());

  test("the hero is the take-home estimate, labelled inside the hero; the strip is pay before tax and what comes off", () => {
    const { container } = customRender(
      <TakeHomeCalculator initialSalary={32_000} />,
      withProfile(),
    );
    const heroText = hero(container)?.textContent ?? "";
    // The hero no longer leads with the saved salary (owner ruling 2026-11-15).
    expect(heroText).not.toContain("Salary before tax");
    expect(heroText).not.toContain("£32,000");
    // £32,000, 5% net-pay pension, England: the same figure dashboard and budget show.
    expect(heroText).toMatch(/Monthly take-home pay.*£2,10[67]/);
    // The estimate is named inside the hero itself, once.
    // Owner, 20 December 2026: the tag reads "Estimated".
    expect(hero(container)?.querySelector("[data-estimate-label]")?.textContent).toBe("Estimated");
    expect(container.querySelectorAll("[data-estimate-label]")).toHaveLength(1);
    const values = [...container.querySelectorAll("[data-kpi-value]")].map((el) =>
      Number((el.textContent ?? "").replaceAll(/[£,]/g, "")),
    );
    expect(values).toHaveLength(3);
    // The 3-card strip uses KpiStrip's standard 2+1 phone layout (never overriding :first-child to span alongside :nth-child(3)).
    const stripClass = container.querySelector('[data-density="compact"]')?.className ?? "";
    expect(stripClass).toContain("[&_>_:nth-child(3):last-child]:grid-c_1_/_-1");
    expect(stripClass).not.toContain(":first-child");
    // Monthly pay before tax (£2,667) less tax and NI and pension is the hero's take-home.
    const takeHome = Number(/£([\d,]+)/.exec(heroText)?.[1]?.replaceAll(",", ""));
    expect(values[0]).toBe(2667);
    expect((values[0] ?? 0) - (values[1] ?? 0) - (values[2] ?? 0)).toBe(takeHome);
    expect(container.textContent).not.toMatch(/£[\d,]+\.\d{2}/);
  });

  test("the hero is the selector's monthly take-home, rounded once from the yearly figure", () => {
    // 2026/27, £12,322 salary, 5% net-pay pension: pension 616.10; pay after it 11,705.90 is under
    // the 12,570 Personal Allowance and the salary is under the 12,570 NI primary threshold, so no
    // tax or NI. Take-home 11,705.90 a year, 11,705.90 / 12 = 975.49 a month: £975, the figure
    // every other surface shows. Rounding the year first (11,706 / 12 = 975.50) gave £976.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-03T12:00:00Z"));
    const { container } = customRender(
      <TakeHomeCalculator initialSalary={12_322} />,
      withProfile(),
    );
    expect(hero(container)?.textContent).toMatch(/Monthly take-home pay.*£975(?!\d)/);
    // Pay before tax £1,027 (12,322 / 12 = 1,026.83); the pension card takes the pound of rounding
    // (616.10 / 12 = 51.34, shown £52) so the strip still adds up to the hero.
    const values = [...container.querySelectorAll("[data-kpi-value]")].map((el) =>
      Number((el.textContent ?? "").replaceAll(/[£,]/g, "")),
    );
    expect(values).toEqual([1027, 0, 52]);
  });

  test("wires FigureWorking on hero and all 3 KPI cards", () => {
    const { getByRole } = customRender(
      <TakeHomeCalculator initialSalary={32_000} />,
      withProfile(),
    );
    expect(getByRole("button", { name: "How take-home pay is worked out" })).toBeDefined();
    expect(getByRole("button", { name: "How monthly pay before tax is worked out" })).toBeDefined();
    expect(
      getByRole("button", { name: "How tax and National Insurance is worked out" }),
    ).toBeDefined();
    expect(getByRole("button", { name: "How pension is worked out" })).toBeDefined();
  });

  test("each card shows the engine's own monthly part, the same total its working reaches", async () => {
    // £42,000, 5% net-pay pension, Plan 2, 2026/27 England: the engine's monthly parts are tax
    // and NI £651 (455 + 196, with the £1 rounding on Income Tax) and pension and loan £270
    // (175 + 95). 3,500 - 651 - 270 = 2,579, the hero.
    vi.useFakeTimers({ now: new Date("2026-12-03T12:00:00Z"), toFake: ["Date"] });
    const { container, getByRole, findByRole } = customRender(
      <TakeHomeCalculator initialSalary={42_000} />,
      withProfile({ taxRegion: "ENGLAND", studentLoanPlans: ["PLAN_2"] }),
    );
    const values = [...container.querySelectorAll("[data-kpi-value]")].map((el) => el.textContent);
    expect(values).toEqual(["£3,500", "£651", "£270"]);
    expect(hero(container)?.textContent).toContain("£2,579");
    fireEvent.click(getByRole("button", { name: "How tax and National Insurance is worked out" }));
    expect((await findByRole("dialog")).textContent).toMatch(
      /=\s*equals\s*Tax and National Insurance a month £651(?![\d.,])/,
    );
  });

  test("pay before tax and the details table read the engine's result, never work it out again (Law 16)", async () => {
    // Stand-in values the page could only show by reading them from the engine's result.
    const actual =
      await vi.importActual<typeof import("@flump/finance-engine")>("@flump/finance-engine");
    vi.mocked(selectPayPage).mockImplementation((...args) => {
      const real = actual.selectPayPage(...args);
      if (real.state.kind !== "workedOut") {
        return real;
      }
      const takeHome = real.state.takeHome;
      return {
        ...real,
        state: {
          ...real.state,
          takeHome: {
            ...takeHome,
            monthlyParts: { ...takeHome.monthlyParts, nationalInsurance: 777 },
            workings: {
              ...takeHome.workings,
              payBeforeTax: { ...takeHome.workings.payBeforeTax, total: 2999 },
            },
          },
        },
      };
    });
    try {
      const { container, getByRole } = customRender(
        <TakeHomeCalculator initialSalary={32_000} />,
        withProfile(),
      );
      const values = [...container.querySelectorAll("[data-kpi-value]")].map(
        (el) => el.textContent,
      );
      expect(values[0]).toBe("£2,999");
      fireEvent.click(getByRole("button", { name: "Show details" }));
      const table = getByRole("table", { name: "Where your pay goes each month" });
      expect(table.textContent).toContain("£777");
    } finally {
      vi.mocked(selectPayPage).mockImplementation(actual.selectPayPage);
    }
  });

  test("includes the saved student loan in the third KPI and as its own row", () => {
    const { container, getAllByText, getByRole, getByText } = customRender(
      <TakeHomeCalculator initialSalary={45_000} />,
      withProfile({ studentLoanPlans: ["PLAN_2"] } as Partial<UserProfile>),
    );
    // Once, as the third KPI: no bar repeats it, and no caption repeats the label.
    expect(getAllByText("Pension and student loan")).toHaveLength(1);
    expect(getByText("After tax and deductions")).toBeDefined();
    expect(container.textContent).not.toContain("Comes off your pay each month");
    expect(container.querySelectorAll("[data-kpi-value]").length).toBe(3);
    fireEvent.click(getByRole("button", { name: "Show details" }));
    expect(getByRole("rowheader", { name: "Student loan" })).toBeDefined();
  });

  test("starts from salary sacrifice only when the user saved it", () => {
    const net = customRender(<TakeHomeCalculator initialSalary={45_000} />, withProfile());
    const netText = net.container.textContent;
    net.unmount();
    const sacrifice = customRender(
      <TakeHomeCalculator initialSalary={45_000} />,
      // A changed employer rate marks the method as the user's own choice (not the legacy default).
      withProfile({ isSalarySacrifice: true, pensionEmployerPercent: 4 }),
    );
    expect(sacrifice.container.textContent).not.toBe(netText);
  });

  test("says which rates are used when the calendar is past the latest supported year", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2028-06-01T12:00:00Z"));
    const { getByText } = customRender(
      <TakeHomeCalculator initialSalary={45_000} />,
      withProfile(),
    );
    expect(getByText(/Using 2027\/28 rates/)).toBeDefined();
  });
});

describe("<TakeHomeCalculator /> empty states", () => {
  test.each([
    ["undefined", undefined],
    ["null", null],
    ["zero", 0],
  ])("with no saved salary (%s) shows one prompt and one button, never £0", (_l, salary) => {
    const { container, getByRole, queryByRole } = customRender(
      <TakeHomeCalculator initialSalary={salary} />,
      withProfile(),
    );
    expect(getByRole("link", { name: "Add salary" }).getAttribute("href")).toBe(
      "/app/profile#settings-age-and-pay",
    );
    expect(hero(container)).toBeNull();
    expect(queryByRole("tab")).toBeNull();
    expect(findFigures(container)).toHaveLength(0);
  });

  test("names the missing facts when only the pension details are unanswered", () => {
    const { container, getByText, getByRole } = customRender(
      <TakeHomeCalculator initialSalary={45_000} />,
      withProfile({ pensionPercent: null as unknown as number }),
    );
    // The hero's own prompt names what to add; the saved salary shows beneath, never as a hero.
    expect(
      getByText("Add your pension contribution to see an estimate of your take-home pay."),
    ).toBeDefined();
    expect(getByRole("link", { name: "Add your details" })).toBeDefined();
    expect(getByText("Salary before tax")).toBeDefined();
    expect(hero(container)).toBeNull();
  });
});

const ZONE_SHOW = "Show estimate: change your pay";
/** The zone starts closed below the saved figures. */
const openZone = (getByRole: (role: string, opts: { name: string }) => HTMLElement) =>
  fireEvent.click(getByRole("button", { name: ZONE_SHOW }));

const CHANGE_LABEL = "Increase or decrease in pay a year, before tax";

describe("<TakeHomeCalculator /> the scenario zone", () => {
  test("starts closed with the saved salary and take-home, then the last illustration", () => {
    const { container, getByLabelText, getByRole, queryByLabelText } = customRender(
      <TakeHomeCalculator initialSalary={45_000} />,
      withProfile(),
    );
    const summary = () => container.querySelector('[data-testid="scenario-zone-summary"]');
    const toggle = getByRole("button", { name: ZONE_SHOW });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(queryByLabelText(CHANGE_LABEL)).toBeNull();
    // The hero's tag reads "Estimated", so the page's one notice shows with the zone closed (R6).
    expect(container.querySelectorAll('[data-notice="projection"]')).toHaveLength(1);
    expect(container.textContent).toContain("These tax figures have not yet been checked");
    // The take-home figure stays in the hero alone (one headline figure), so the summary names
    // the salary and points at it.
    expect(summary()?.textContent).toBe(
      "Starting from your saved salary of £45,000 a year and your take-home pay above.",
    );
    fireEvent.click(toggle);
    fireEvent.change(getByLabelText(CHANGE_LABEL), { target: { value: "10000" } });
    fireEvent.click(getByRole("button", { name: "Hide estimate" }));
    expect(summary()?.textContent).toMatch(
      /^Your illustration: a £10,000 pay rise adds an estimated £[\d,]+ a month to your take-home pay\.$/,
    );
  });

  test("a fall in pay has its own summary, with no minus signs in the words", () => {
    const { container, getByLabelText, getByRole } = customRender(
      <TakeHomeCalculator initialSalary={45_000} />,
      withProfile(),
    );
    openZone(getByRole);
    fireEvent.change(getByLabelText(CHANGE_LABEL), { target: { value: "-5000" } });
    fireEvent.click(getByRole("button", { name: "Hide estimate" }));
    expect(container.querySelector('[data-testid="scenario-zone-summary"]')?.textContent).toMatch(
      /^Your illustration: £5,000 less pay a year takes an estimated £[\d,]+ a month off your take-home pay\.$/,
    );
  });

  test("the slider runs from £50,000 less to £50,000 more, and never below the salary", () => {
    const high = customRender(<TakeHomeCalculator initialSalary={80_000} />, withProfile());
    openZone(high.getByRole);
    const slider = high.getByRole("slider");
    expect(slider.getAttribute("min")).toBe("-50000");
    expect(slider.getAttribute("max")).toBe("50000");
    high.unmount();
    const low = customRender(<TakeHomeCalculator initialSalary={20_000} />, withProfile());
    openZone(low.getByRole);
    // £500 of pay is the least left: 20,000 - 500 = 19,500.
    expect(low.getByRole("slider").getAttribute("min")).toBe("-19500");
  });

  test("a change in pay changes the outcome, never the headline, sends no request, and resets", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { container, getByLabelText, getByRole, queryByRole, queryByText } = customRender(
      <TakeHomeCalculator initialSalary={45_000} />,
      withProfile(),
    );
    openZone(getByRole);
    const saved = hero(container)?.textContent;
    const reset = () => getByRole("button", { name: "Reset to saved figures" });
    expect(queryByText("Illustration, not saved")).toBeNull();
    expect(queryByRole("button", { name: "Reset to saved figures" })).toBeNull();

    const input = getByLabelText(CHANGE_LABEL) as HTMLInputElement;
    expect(input.type).not.toBe("number");
    fireEvent.change(input, { target: { value: "-10000" } });
    expect(hero(container)?.textContent).toBe(saved);
    expect(reset()).toBeDefined();
    expect(fetchSpy).not.toHaveBeenCalled();

    fireEvent.click(reset());
    expect(queryByRole("button", { name: "Reset to saved figures" })).toBeNull();
    fetchSpy.mockRestore();
  });

  test("lists what changes each month, from the engine's parts", () => {
    const { getByRole } = customRender(
      <TakeHomeCalculator initialSalary={32_000} />,
      withProfile(),
    );
    openZone(getByRole);
    // The default £5,000 rise on £32,000 (pay-page.test.ts works it out by hand).
    const rows = within(getByRole("list"))
      .getAllByRole("listitem")
      .map((li) => li.textContent?.replace(/plus £[\d,]+$/, ""));
    expect(rows).toEqual([
      "Pay before tax+£416",
      "Income Tax+£79",
      "National Insurance+£33",
      "Pension+£21",
      "Take-home pay+£283",
    ]);
  });

  test("has no 'next £1,000' tab or options, no calculator link and no savings hand-over", () => {
    const { container, getByLabelText, getByRole, queryByRole } = customRender(
      <TakeHomeCalculator initialSalary={45_000} />,
      withProfile(),
    );
    openZone(getByRole);
    expect(queryByRole("tab")).toBeNull();
    expect(queryByRole("button", { name: "Salary and deduction options" })).toBeNull();
    expect(container.querySelector('[data-testid="marginal-rate-explorer"]')).toBeNull();
    // Owner, 20 December 2026 (T9): the savings forecast hand-over and the calculator link left.
    expect(queryByRole("link", { name: /pay rise calculator/ })).toBeNull();
    expect(queryByRole("button", { name: /savings forecast/ })).toBeNull();
    fireEvent.change(getByLabelText(CHANGE_LABEL), { target: { value: "-5000" } });
    expect(queryByRole("button", { name: /savings forecast/ })).toBeNull();
  });

  test("shows the 'Unverified estimate' sentence once, in the page's one notice, with the zone open", () => {
    const { container, getByRole } = customRender(
      <TakeHomeCalculator initialSalary={45_000} />,
      withProfile(),
    );
    const count = () =>
      (container.textContent?.match(/These tax figures have not yet been checked/g) ?? []).length;
    openZone(getByRole);
    expect(container.querySelectorAll('[data-notice="projection"]')).toHaveLength(1);
    expect(count()).toBe(1);
  });
});

describe("<TakeHomeCalculator /> typed take-home", () => {
  test("shows the typed take-home as entered, the parts as one prompt to add salary, and no pay-rise what-if", () => {
    const { container, getByRole, getByText, queryByRole, queryByText } = customRender(
      <TakeHomeCalculator initialSalary={null} />,
      withProfile({ annualSalary: null, monthlyTakeHome: 2500 }),
    );
    const heroText = hero(container)?.textContent ?? "";
    // Typed net pay is the take-home itself (owner decision 2 option A): £2,500 a month.
    expect(heroText).toContain("Monthly take-home pay");
    expect(heroText).toContain("£2,500");
    expect(heroText).toContain("The take-home pay you entered");
    // It is the user's own figure, not an estimate.
    expect(container.querySelector("[data-estimate-label]")).toBeNull();
    expect(getByText("Add your salary before tax to see what comes off your pay")).toBeDefined();
    expect(getByRole("link", { name: "Add salary" }).getAttribute("href")).toBe(
      "/app/profile#settings-age-and-pay",
    );
    expect(queryByRole("button", { name: "Show estimate: change your pay" })).toBeNull();
    expect(queryByText(/£0\b/)).toBeNull();
  });

  test("a saved salary always wins over a typed take-home", () => {
    const { container } = customRender(
      <TakeHomeCalculator initialSalary={32_000} />,
      withProfile({ monthlyTakeHome: 2500 }),
    );
    const heroText = hero(container)?.textContent ?? "";
    expect(heroText).not.toContain("The take-home pay you entered");
    expect(heroText).not.toContain("£2,500");
  });
});

describe("<TakeHomeCalculator /> in 2027/28 (refused rates)", () => {
  afterEach(() => vi.useRealTimers());
  const in2027 = () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-05-01T12:00:00Z"));
  };

  test("a Scottish taxpayer sees the refusal line in the hero, not a figure, and the salary still shows", () => {
    in2027();
    const { container } = customRender(
      <TakeHomeCalculator initialSalary={40_000} />,
      withProfile({ taxRegion: "SCOTLAND" }),
    );
    expect(container.textContent).toContain(
      "Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year.",
    );
    expect(container.querySelector("[data-estimate-label]")).toBeNull();
    // The saved salary still shows beneath.
    expect(container.textContent).toContain("£40,000");
  });

  test("a Plan 1 loan is left out and the hero says so", () => {
    in2027();
    const { container } = customRender(
      <TakeHomeCalculator initialSalary={40_000} />,
      withProfile({ taxRegion: "ENGLAND", studentLoanPlans: ["PLAN_1"] }),
    );
    expect(hero(container)?.textContent).toContain(
      "The 2027/28 repayment threshold for this student loan plan is not published yet, so repayments are not included.",
    );
  });
});

describe("<TakeHomeCalculator /> outside the UK", () => {
  test("shows the typed take-home, with no salary, deductions or what-if", () => {
    const { container } = customRender(
      <TakeHomeCalculator initialSalary={32_000} />,
      withProfile({ country: "IE", monthlyTakeHome: 2500, annualSalary: 32_000 }),
    );
    expect(hero(container)?.textContent).toContain("£2,500");
    expect(container.textContent).not.toMatch(
      /National Insurance|student loan|salary|Estimate a change/i,
    );
  });

  test("asks for the take-home pay when none is typed, never a salary", () => {
    const { container } = customRender(
      <TakeHomeCalculator initialSalary={32_000} />,
      withProfile({ country: "IE", monthlyTakeHome: null, annualSalary: 32_000 }),
    );
    expect(container.textContent).toMatch(/take-home pay/i);
    expect(container.textContent).not.toMatch(/£|salary/i);
  });
});

const drawWithFeatures = (features: RolloutFeatures, salary: number | null = 32_000) =>
  customRender(
    <RolloutFeaturesContext.Provider value={features}>
      <TakeHomeCalculator initialSalary={salary} />
    </RolloutFeaturesContext.Provider>,
    withProfile(),
  );

describe("<TakeHomeCalculator /> parental leave pay", () => {
  const NAME = { name: "Parental leave pay" };

  test("shows under the pay what-if only while its own switch is on", () => {
    const { getByRole } = drawWithFeatures(["pay", "parentalLeave"]);
    expect(getByRole("heading", NAME)).toBeDefined();
  });

  test.each<[string, RolloutFeatures]>([
    ["off", ["pay"]],
    ["not known", null],
  ])("stays hidden while the switch is %s", (_label, features) => {
    expect(drawWithFeatures(features).queryByRole("heading", NAME)).toBeNull();
  });

  test("stays hidden with no take-home pay to start from", () => {
    expect(drawWithFeatures(["parentalLeave"], null).queryByRole("heading", NAME)).toBeNull();
  });
});
