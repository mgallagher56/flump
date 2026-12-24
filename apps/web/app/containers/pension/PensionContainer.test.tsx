import type { RawAccount, RawAccountDetail } from "@flump/finance-engine";
import { expectPageRules } from "@repo/ui/testing";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { SAVINGS_RANGES } from "~/components/charts/AccountLineChart/__fixtures__/accountLineChart";
import type { AccountLineChartRanges } from "~/components/charts/AccountLineChart/AccountLineChart";
import type { UserProfile, UserProfileUpdate } from "~/hooks/useUserProfile";
import { expectNotSaved, InExample } from "~/testUtils/inExample";

const mockSubmit = vi.hoisted(() => vi.fn());
const mockUpdateProfile = vi
  .fn<(update: UserProfileUpdate) => Promise<object>>()
  .mockResolvedValue({});
const mockMarkChecklistStep = vi.fn().mockResolvedValue({});

/** The loader data this page reads. */
type PensionFixture = {
  accounts: Array<RawAccount>;
  accountDetails: Array<RawAccountDetail>;
  // The page falls back to the root profile when the loader sends none.
  userProfile?: Partial<UserProfile>;
  balanceLine?: AccountLineChartRanges;
};

let testLoaderData: PensionFixture = {
  accounts: [
    {
      id: "p1",
      name: "Current Workplace Pot",
      type: "Pension",
      balance: 10_000,
      interestRate: 6.0,
      monthlyContribution: 100,
      isCurrent: true,
    },
    {
      id: "p2",
      name: "Old Employer Pot",
      type: "Pension",
      balance: 20_000,
      interestRate: 5.0,
      monthlyContribution: 50,
      isCurrent: false,
    },
  ],
  accountDetails: [],
  userProfile: {
    annualSalary: 50_000,
    pensionPercent: 5.0,
    pensionEmployerPercent: 3.0,
    isSalarySacrifice: true,
    isSalarySacrificeEmployerNi: false,
    employmentType: "employed",
    setupChecklistCompletedSteps: ["pension"],
  },
};

let testProfileData: Partial<UserProfile> | undefined = {
  annualSalary: 50_000,
  pensionPercent: 5.0,
  pensionEmployerPercent: 3.0,
  isSalarySacrifice: true,
  isSalarySacrificeEmployerNi: false,
  employmentType: "employed",
  setupChecklistCompletedSteps: ["pension"],
};

const defaultLoaderData = testLoaderData;
const defaultProfileData = testProfileData;

let mockHash = "";
const search = vi.hoisted(() => ({ params: new URLSearchParams(), set: vi.fn() }));

vi.mock("react-router", () => ({
  // The add deep link (?add=1, useAddParam) reads the address; tests set `search.params`.
  useSearchParams: () => [search.params, search.set],
  useLocation: () => ({ hash: mockHash, pathname: "/app/pension", search: "" }),
  Link: ({ children, to }: { children?: ReactNode; to: string }) => <a href={to}>{children}</a>,
  useLoaderData: () => testLoaderData,
  useNavigate: () => vi.fn(),
  useFetcher: () => ({
    submit: mockSubmit,
    state: "idle",
  }),
}));

vi.mock("~/hooks/useUserProfile", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~/hooks/useUserProfile")>()),
  useUserProfile: () => ({
    profile: testProfileData,
    updateProfile: mockUpdateProfile,
    markChecklistStep: mockMarkChecklistStep,
  }),
}));

vi.mock("~/hooks/useFormatCurrency", () => ({
  useFormatCurrency: () => ({
    formatCurrency: (val: number) => `£${Math.round(val).toLocaleString()}`,
  }),
}));

vi.mock("recharts", async () => {
  const actual = await vi.importActual<typeof import("recharts")>("recharts");
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children?: ReactNode }) => (
      <div style={{ width: 500, height: 300 }}>{children}</div>
    ),
  };
});

import PensionContainer from "./PensionContainer";

const AGE = 35;
/** The onboarded user from the E16 audit: £58,000, 8% and 3%, one £96,000 pot. */
const FILLED = {
  accounts: [
    {
      id: "w1",
      name: "Workplace pot",
      type: "Pension",
      balance: 96_000,
      interestRate: 5,
      monthlyContribution: null,
      isCurrent: true,
    },
  ],
  accountDetails: [],
  userProfile: {
    annualSalary: 58_000,
    pensionPercent: 8,
    pensionEmployerPercent: 3,
    isSalarySacrifice: false,
    isSalarySacrificeEmployerNi: false,
    employmentType: "employed" as const,
    birthYear: new Date().getFullYear() - AGE,
    setupChecklistCompletedSteps: ["pension"],
  },
};

const useFixture = (data: PensionFixture) => {
  testLoaderData = data;
  testProfileData = data.userProfile;
};
/** The same as useFixture, for use inside loops and try blocks. */
const loadFixture = (data: PensionFixture) => {
  testLoaderData = data;
  testProfileData = data.userProfile;
};
const restore = () => {
  testLoaderData = defaultLoaderData;
  testProfileData = defaultProfileData;
};

const zone = () => screen.getByRole("region", { name: "Estimate a change" });
/** The zone starts closed below the saved figures. */
const openZone = () =>
  fireEvent.click(screen.getByRole("button", { name: "Show estimate: change your contribution" }));
const slider = (label: string) => within(zone()).getByLabelText(label) as HTMLInputElement;
const savedText = () =>
  [
    document.querySelector("[data-tone='hero']")?.textContent,
    document.querySelector("[data-kpi-strip='cards']")?.textContent,
    document.getElementById("pension-details")?.textContent,
  ].join("|");

const nextFrame = () =>
  new Promise((resolve) => {
    requestAnimationFrame(() => resolve(null));
  });

const save = async () => {
  fireEvent.click(screen.getByRole("button", { name: /Save details/i }));
  await waitFor(() => expect(mockUpdateProfile).toHaveBeenCalled());
  return mockUpdateProfile.mock.calls[0]?.[0];
};

const edit = () => {
  render(<PensionContainer />);
  fireEvent.click(screen.getByRole("button", { name: "Edit salary and contributions" }));
};

const saved = (annualSalary: number, extra: Partial<UserProfile> = {}) =>
  loadFixture({
    ...FILLED,
    userProfile: {
      ...FILLED.userProfile,
      annualSalary,
      pensionPercent: 0,
      pensionEmployerPercent: 0,
      ...extra,
    },
  });

const trapNote = () => document.getElementById("pension-trap-note");

describe("PensionContainer", () => {
  beforeEach(restore);

  describe("page rules (E16 PR 7)", () => {
    it("keeps to 12 figures and one notice with the balance line, the zone open or closed", () => {
      useFixture({ ...FILLED, balanceLine: SAVINGS_RANGES });
      const { container } = render(<PensionContainer />);
      expectPageRules(container, { maxFigures: 12, maxNotSet: 0, projectionNotices: 1 });
      openZone();
      expectPageRules(container, { maxNotSet: 0, projectionNotices: 1 });
    });

    it("filled: one hero, one primary button, one notice, at most 12 figures before disclosure", () => {
      useFixture(FILLED);
      const { container } = render(<PensionContainer />);
      // The scenario zone starts closed, so its one notice is behind the disclosure.
      expectPageRules(container, { maxFigures: 12, maxNotSet: 0, projectionNotices: 0 });
      openZone();
      expectPageRules(container, { maxFigures: 12, maxNotSet: 0, projectionNotices: 1 });
      const hero = container.querySelector("[data-tone='hero']");
      expect(hero?.textContent).toContain("Total in your pots");
      expect(hero?.textContent).toContain("£96,000");
      // No chips, no PLSA bar, no "Employer and growth" sentence in the default view.
      expect(container.textContent).not.toMatch(/PLSA|Living Standards|Employer and growth/);
      expect(screen.queryByRole("button", { name: /^\d+%$/ })).toBeNull();
    });

    it("filled: the first view is the hero plus what goes in each month, with no projection", () => {
      useFixture(FILLED);
      const { container } = render(<PensionContainer />);
      const headings = screen.getAllByRole("heading").map((h) => h.tagName);
      expect(headings[0]).toBe("H1");
      const strip = container.querySelector("[data-kpi-strip='cards']") as HTMLElement;
      const cards = Array.from(strip.children).map((c) => c.textContent ?? "");
      expect(cards).toEqual(["Going in each month£532You and your employer"]);
      // Projections moved to the Retirement page (decision RD6).
      expect(container.textContent).not.toMatch(
        /Income at retirement|Retirement age|Estimated pot|in today's money|4% of the pot/,
      );
      const firstView = document.createElement("div");
      firstView.append(
        (container.querySelector("[data-tone='hero']") as HTMLElement).cloneNode(true),
        strip.cloneNode(true),
      );
      expectPageRules(firstView, { maxFigures: 4 });
    });

    it("filled: the details card holds salary, both contributions and method, then the pots", () => {
      useFixture(FILLED);
      render(<PensionContainer />);
      const details = screen.getByRole("region", { name: "Your pots" });
      const rows = Array.from(details.querySelectorAll("dl > div")).map((r) => r.textContent);
      expect(rows).toEqual([
        "Salary£58,000 a year",
        // £58,000 at 8%: 4,640 a year ÷ 12 = £386.67, about £387. At 3%: 1,740 ÷ 12 = £145.
        "You pay8% of salary, about £387 a month",
        "Employer pays3% of salary, about £145 a month",
        "MethodNo salary sacrifice",
      ]);
      const pots = details.querySelectorAll("[data-list-row]");
      expect(pots).toHaveLength(1);
      // With one pot the hero carries the balance, so the row shows the name and opens the pot.
      expect(pots[0]?.textContent).not.toContain("£96,000");
      const row = within(pots[0] as HTMLElement);
      expect(row.getAllByRole("link")).toHaveLength(1);
      expect(row.queryByRole("button")).toBeNull();
    });

    it("empty: the header and one prompt, with no strip, zone or drawer", () => {
      useFixture({
        accounts: [],
        accountDetails: [],
        userProfile: { annualSalary: null, setupChecklistCompletedSteps: ["pension"] },
      });
      const { container } = render(<PensionContainer />);
      expectPageRules(container, { maxFigures: 0, projectionNotices: 0 });
      expect(screen.getByRole("heading", { level: 2, name: "No pension pots yet" })).toBeDefined();
      expect(screen.getAllByRole("button", { name: "Add pension pot" })).toHaveLength(1);
      expect(screen.queryByRole("region", { name: /Estimate a change/ })).toBeNull();
      expect(container.querySelector("[data-kpi-strip='cards']")).toBeNull();
    });
  });

  describe("the link to the retirement plan", () => {
    it("shows one plain link when the Retirement page is available", () => {
      useFixture(FILLED);
      render(<PensionContainer />);
      const line = screen.getByTestId("pension-retirement-link");
      expect(line.textContent).toBe(
        "Your retirement plan shows what your pots could give you each year. Open your retirement plan",
      );
      const link = within(line).getByRole("link", { name: "Open your retirement plan" });
      expect(link.getAttribute("href")).toBe("/app/retirement");
      expect(within(line).queryByRole("button")).toBeNull();
    });

    it("shows for everyone, with no availability check (owner, 20 Nov 2026)", () => {
      useFixture(FILLED);
      render(<PensionContainer />);
      expect(screen.getByRole("link", { name: "Open your retirement plan" })).toBeDefined();
    });
  });

  it("opening the page with pots writes no checklist step (LD-2, CS-6)", () => {
    useFixture(FILLED);
    render(<PensionContainer />);
    // Slice 8: the Dashboard reads the pension step from the saved pots; a visit writes nothing.
    expect(mockMarkChecklistStep).not.toHaveBeenCalled();
  });

  it("keeps the UK pension rules as saved facts in one quiet drawer", () => {
    useFixture(FILLED);
    render(<PensionContainer />);
    expect(screen.queryByRole("button", { name: "Assumptions and UK rules" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "UK pension rules" }));
    const rules = screen.getByTestId("pension-rules");
    // 11% of £58,000 at the saved figures.
    expect(rules.textContent).toContain("At your saved figures, £6,380 a year is paid in.");
    expect(rules.textContent).not.toMatch(/growth|inflation|4%/i);
  });

  it("scrolls to the details section and focuses its heading for the #pension-details deep link", async () => {
    mockHash = "#pension-details";
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    try {
      render(<PensionContainer />);
      await vi.waitFor(() => expect(scroll).toHaveBeenCalled());
      expect(document.activeElement?.id).toBe("pension-details-title");
    } finally {
      mockHash = "";
    }
  });

  it("edits employer National Insurance, saving to the profile", async () => {
    useFixture({
      ...defaultLoaderData,
      userProfile: { ...defaultProfileData, isSalarySacrifice: null },
    });
    render(<PensionContainer />);
    fireEvent.click(screen.getByRole("button", { name: "Edit salary and contributions" }));
    // A method never answered is null, so the box starts unticked until the user picks it.
    const sacrifice = screen.getByLabelText(/Paid by salary sacrifice/i) as HTMLInputElement;
    expect(sacrifice.checked).toBe(false);
    fireEvent.click(sacrifice);
    const employerNi = screen.getByLabelText(/Employer adds its National Insurance/i);
    fireEvent.click(employerNi);
    expect((employerNi as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /Save details/i }));
    await waitFor(() =>
      expect(mockUpdateProfile).toHaveBeenCalledWith(
        expect.objectContaining({ isSalarySacrifice: true, isSalarySacrificeEmployerNi: true }),
      ),
    );
    restore();
  });

  it("in an example says nothing is saved, and opens no form", () => {
    render(<PensionContainer />, { wrapper: InExample });
    expectNotSaved(screen.getByRole("button", { name: "Edit salary and contributions" }));
    expect(screen.queryByRole("button", { name: /Save details/i })).toBeNull();
  });

  it("editing only the salary never saves the guessed contribution method", async () => {
    mockUpdateProfile.mockClear();
    render(<PensionContainer />);
    fireEvent.click(screen.getByRole("button", { name: "Edit salary and contributions" }));
    fireEvent.change(screen.getByLabelText(/Yearly salary before tax/), {
      target: { value: "60000" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save details/i }));
    await waitFor(() => expect(mockUpdateProfile).toHaveBeenCalled());
    const sent = mockUpdateProfile.mock.calls[0]?.[0];
    expect(sent.annualSalary).toBe(60_000);
    expect(sent).not.toHaveProperty("isSalarySacrifice");
    expect(sent).not.toHaveProperty("isSalarySacrificeEmployerNi");
  });

  it("after a salary-only save, the pension page and take-home read the same method", async () => {
    const { profileFactsFromProfile } = await import("@flump/finance-engine");
    const chosen = {
      ...defaultProfileData,
      pensionPercent: 6,
      pensionEmployerPercent: 4,
      isSalarySacrifice: true,
    };
    useFixture({ ...defaultLoaderData, userProfile: chosen });
    mockUpdateProfile.mockClear();
    render(<PensionContainer />);
    fireEvent.click(screen.getByRole("button", { name: "Edit salary and contributions" }));
    fireEvent.change(screen.getByLabelText(/Yearly salary before tax/), {
      target: { value: "60000" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save details/i }));
    await waitFor(() => expect(mockUpdateProfile).toHaveBeenCalled());
    const stored = { ...chosen, ...mockUpdateProfile.mock.calls[0]?.[0] };
    expect(profileFactsFromProfile(stored).isSalarySacrifice).toBe(true);
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Salary and contributions" })).toBeDefined(),
    );
    expect(screen.getByText("Method").nextElementSibling?.textContent).toBe("Salary sacrifice");
  });

  it("reads rates and method never answered as Not set, and what goes in as unknown", () => {
    useFixture({
      ...defaultLoaderData,
      userProfile: {
        ...defaultProfileData,
        pensionPercent: null,
        pensionEmployerPercent: null,
        isSalarySacrifice: null,
      },
    });
    const { container } = render(<PensionContainer />);
    // The strip is one prompt for the rates: never £0 and never a 5% and 3% stand-in.
    expect(container.textContent).toContain(
      "Add your contribution rates to see what goes in each month",
    );
    expect(container.querySelector("[data-kpi-strip='cards']")).toBeNull();
    const details = screen.getByRole("region", { name: "Your pots" });
    expect(within(details).getByText("You pay").nextElementSibling?.textContent).toBe("Not set");
    expect(within(details).getByText("Employer pays").nextElementSibling?.textContent).toBe(
      "Not set",
    );
    expect(within(details).getByText("Method").nextElementSibling?.textContent).toBe("Not set");
    expect(screen.queryByText(/Assumed/)).toBeNull();
  });

  it("shows a chosen 5% and 3% and salary sacrifice as chosen", () => {
    render(<PensionContainer />);
    const details = screen.getByRole("region", { name: "Your pots" });
    // £50,000 at 5%: 2,500 / 12 = £208.33, about £208. At 3%: 1,500 / 12 = £125.
    expect(within(details).getByText("You pay").nextElementSibling?.textContent).toBe(
      "5% of salary, about £208 a month",
    );
    expect(within(details).getByText("Employer pays").nextElementSibling?.textContent).toBe(
      "3% of salary, about £125 a month",
    );
    expect(within(details).getByText("Method").nextElementSibling?.textContent).toBe(
      "Salary sacrifice",
    );
  });

  it("saves exactly 5% and 3% when chosen, and a blank rate as not set", async () => {
    useFixture({
      ...defaultLoaderData,
      userProfile: { ...defaultProfileData, pensionPercent: null, pensionEmployerPercent: null },
    });
    mockUpdateProfile.mockClear();
    render(<PensionContainer />);
    fireEvent.click(screen.getByRole("button", { name: "Edit salary and contributions" }));
    fireEvent.change(screen.getByLabelText(/Your contribution/), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: /Save details/i }));
    await waitFor(() => expect(mockUpdateProfile).toHaveBeenCalled());
    const sent = mockUpdateProfile.mock.calls[0]?.[0];
    expect(sent.pensionPercent).toBe(5);
    expect(sent.pensionEmployerPercent).toBeNull();
    restore();
  });

  it("shows the saved loader rates on the first render, whatever the root profile holds", async () => {
    const { DEFAULT_PROFILE } =
      await vi.importActual<typeof import("~/hooks/useUserProfile")>("~/hooks/useUserProfile");
    testLoaderData = {
      accounts: [],
      accountDetails: [],
      userProfile: {
        id: "profile-1",
        annualSalary: 42_000,
        pensionPercent: 6,
        pensionEmployerPercent: 4,
        isSalarySacrifice: false,
        isSalarySacrificeEmployerNi: false,
        employmentType: "employed",
      },
    };
    // The root profile is the empty default: this page's own loader profile is the one read.
    testProfileData = DEFAULT_PROFILE;
    const { container } = render(<PensionContainer />);
    const strip = container.querySelector("[data-kpi-strip='cards']") as HTMLElement;
    // 42,000 x (6% + 4%) = 4,200 a year; 4,200 / 12 = £350 a month going in.
    expect(strip.textContent).toContain("Going in each month£350");
    expect(strip.textContent).toContain("You and your employer");
    expect(strip.textContent).not.toContain("Assumed rates");
  });

  it("totals what goes in each month, counting direct payments only from current pots", () => {
    useFixture({
      ...defaultLoaderData,
      userProfile: { ...defaultProfileData, birthYear: new Date().getFullYear() - AGE },
    });
    const { container } = render(<PensionContainer />);
    const strip = container.querySelector("[data-kpi-strip='cards']") as HTMLElement;
    // £208 you + £125 employer + £100 into the current pot; the past pot's £50 is not counted.
    expect(strip.textContent).toContain("Going in each month£433");
    // The fixture's 5% and 3% are the user's own choice: no assumed caption.
    expect(strip.textContent).toContain("You, your employer and payments into your pots");
    expect(strip.textContent).not.toContain("Assumed");
    const rows = container.querySelectorAll("[data-list-row]");
    expect(rows[0]?.textContent).toContain("a month");
    expect(rows[1]?.textContent).toContain("Past pot");
  });

  it("keeps a saved 0% contribution rate as 0%", () => {
    useFixture({
      ...FILLED,
      userProfile: { ...FILLED.userProfile, pensionPercent: 0, pensionEmployerPercent: 0 },
    });
    render(<PensionContainer />);
    const details = screen.getByRole("region", { name: "Your pots" });
    expect(within(details).getByText("You pay").nextElementSibling?.textContent).toBe(
      "0% of salary",
    );
  });

  it("with pots but no salary, the zone asks for the salary instead of showing a figure", () => {
    useFixture({
      ...FILLED,
      userProfile: { ...FILLED.userProfile, annualSalary: null },
    });
    const { container } = render(<PensionContainer />);
    expect(
      screen.getByText(/to see the effect of a change on your take-home pay and your pot/),
    ).toBeDefined();
    expect(container.querySelector("input[type='range']")).toBeNull();
  });

  describe("the £100,000 line (E31, ruling 6)", () => {
    it("is hidden below £90,000 and above £125,140", () => {
      saved(89_999);
      const { unmount } = render(<PensionContainer />);
      expect(trapNote()).toBeNull();
      unmount();
      saved(125_141);
      render(<PensionContainer />);
      expect(trapNote()).toBeNull();
    });

    it("in the band: one factual line with no heading or warning, after the scenario zone", () => {
      saved(110_000);
      render(<PensionContainer />);
      const note = trapNote() as HTMLElement;
      expect(note.textContent).toContain(
        "Your adjusted net income is above £100,000, where the Personal Allowance reduces.",
      );
      // One standard notice per page: the line carries no badge of its own.
      expect(note.textContent).not.toContain("Unverified estimate");
      expect(within(note).queryByRole("heading")).toBeNull();
      expect(note.textContent).not.toMatch(/marginal rate|£100k|trap|escape/i);
      expect(zone().compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      // The page's one notice carries the standard unverified sentence.
      openZone();
      expect(zone().querySelector("[data-notice='projection']")?.textContent).toContain(
        "Unverified estimate.",
      );
    });

    it("below £100,000: states the threshold, with no action", () => {
      saved(95_000);
      render(<PensionContainer />);
      expect(trapNote()?.textContent).toContain(
        "The Personal Allowance reduces when adjusted net income is above £100,000.",
      );
      openZone();
      expect(zone().querySelector("[data-notice='projection']")?.textContent).toContain(
        "Unverified estimate.",
      );
      expect(screen.queryByRole("button", { name: "Model this contribution" })).toBeNull();
    });

    it("uses saved adjusted net income, net of a salary sacrifice contribution", () => {
      saved(130_000, { pensionPercent: 10, isSalarySacrifice: true });
      render(<PensionContainer />);
      // £130,000 less 10% sacrifice is £117,000: inside the band.
      expect(trapNote()).not.toBeNull();
    });

    it("Model this contribution seeds the contribution input and makes no save call", () => {
      saved(110_000, { pensionPercent: 5, pensionEmployerPercent: 4 });
      mockUpdateProfile.mockClear();
      mockSubmit.mockClear();
      render(<PensionContainer />);
      const scrolled: Array<string | undefined> = [];
      Element.prototype.scrollIntoView = function (this: Element) {
        scrolled.push(this.id);
      };
      fireEvent.click(screen.getByRole("button", { name: "Model this contribution" }));
      expect(scrolled).toContain("pension-scenario-zone");
      expect(screen.queryByRole("tab")).toBeNull();
      expect(Number(slider("Your contribution").value)).toBeGreaterThan(5);
      expect(mockUpdateProfile).not.toHaveBeenCalled();
      expect(mockSubmit).not.toHaveBeenCalled();
    });

    // Slice 8: no browser baseline is read any more, so this proves the saved profile is used.
    it("seeds a contribution that lands at £100,000 from the saved profile", async () => {
      const { calculate100kTaxTrap } = await import("@flump/finance-engine");
      saved(110_000, { pensionPercent: 5, pensionEmployerPercent: 4 });
      render(<PensionContainer />);
      expect(trapNote()?.textContent).toContain("brings it back to that line.");
      fireEvent.click(screen.getByRole("button", { name: "Model this contribution" }));
      const percent = Number(slider("Your contribution").value);
      const ani = (pct: number) =>
        calculate100kTaxTrap(110_000, pct, false, "ENGLAND_NI_WALES").adjustedNetIncome;
      expect(ani(percent)).toBeLessThanOrEqual(100_000);
      expect(ani(percent - 0.5)).toBeGreaterThan(100_000);
    });

    // Slice 8: no browser baseline is read any more, so this proves the saved region is used.
    it("reads the region from the saved profile (PP-9)", () => {
      saved(110_000, { taxRegion: "SCOTLAND" });
      const scottish = render(<PensionContainer />);
      expect(screen.queryByRole("button", { name: "About Tax region" })).toBeNull();
      scottish.unmount();
      saved(110_000, { taxRegion: "ENGLAND" });
      const english = render(<PensionContainer />);
      expect(screen.queryByRole("button", { name: "About Tax region" })).toBeNull();
      english.unmount();
      saved(110_000);
      render(<PensionContainer />);
      // No saved region: the assumption sits behind the "i" beside the line (owner item 23).
      expect(screen.queryByText(/uses England, Wales and Northern Ireland/i)).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "About Tax region" }));
      expect(screen.getByText(/uses England, Wales and Northern Ireland/i)).toBeDefined();
      expect(screen.getByRole("link", { name: /set your region/i }).getAttribute("href")).toBe(
        "/app/profile",
      );
    });
  });

  describe("which pots and facts the page reads", () => {
    const strip = () => document.querySelector("[data-kpi-strip='cards']") as HTMLElement | null;

    it("lists only pension accounts as pots", () => {
      useFixture({
        ...FILLED,
        accounts: [
          ...FILLED.accounts,
          { id: "s1", name: "Rainy day", type: "Savings", balance: 5000, isCurrent: true },
        ],
      });
      render(<PensionContainer />);
      const details = screen.getByRole("region", { name: "Your pots" });
      const pots = details.querySelectorAll("[data-list-row]");
      expect(pots).toHaveLength(1);
      expect(pots[0]?.textContent).toContain("Workplace pot");
      expect(details.textContent).not.toContain("Rainy day");
    });

    it("reads the root profile when the loader sends no profile", async () => {
      const { calculateEmployerNISavings, getCurrentUKTaxYear } =
        await import("@flump/finance-engine");
      const { normalizeProfile } =
        await vi.importActual<typeof import("~/hooks/useUserProfile")>("~/hooks/useUserProfile");
      testLoaderData = { accounts: FILLED.accounts, accountDetails: [] };
      testProfileData = normalizeProfile({
        ...FILLED.userProfile,
        isSalarySacrifice: true,
        isSalarySacrificeEmployerNi: true,
      });
      render(<PensionContainer />);
      // £58,000 salary, 8% sacrificed: 58,000 x 8 / 100 = 4,640 a year. The salary is far above the
      // employer NI threshold, so all 4,640 saves employer NI at 15%: 4,640 x 0.15 = 696.
      expect(calculateEmployerNISavings(58_000, 4640, getCurrentUKTaxYear())).toBe(696);
      // You 4,640 + employer 3% of 58,000 = 1,740 + NI 696 = 7,076 a year; 7,076 / 12 = 589.67,
      // shown as £590.
      expect(strip()?.textContent).toContain("Going in each month£590");
      expect(screen.getByText("Method").nextElementSibling?.textContent).toContain(
        "Salary sacrifice",
      );
      // The saved employment type reaches the take-home tool, so it asks for nothing.
      openZone();
      expect(zone().textContent).not.toContain("Add your employment type");
    });

    it("with no salary, no payments into pots and no rates, asks for the salary first", () => {
      useFixture({
        ...FILLED,
        userProfile: {
          ...FILLED.userProfile,
          annualSalary: null,
          pensionPercent: null,
          pensionEmployerPercent: null,
        },
      });
      const { container } = render(<PensionContainer />);
      expect(container.textContent).toContain("Add your salary to see what goes in each month");
      expect(container.textContent).not.toContain("Add your contribution rates");
    });

    it("reads the saved region from the root profile when the loader sends no profile", async () => {
      const { normalizeProfile } =
        await vi.importActual<typeof import("~/hooks/useUserProfile")>("~/hooks/useUserProfile");
      testLoaderData = { accounts: FILLED.accounts, accountDetails: [] };
      testProfileData = normalizeProfile({
        ...FILLED.userProfile,
        annualSalary: 110_000,
        pensionPercent: 0,
        pensionEmployerPercent: 0,
        taxRegion: "SCOTLAND",
      });
      render(<PensionContainer />);
      // 110,000 with nothing paid in is inside the band, and the region is known: no assumption tip.
      expect(document.getElementById("pension-trap-note")).not.toBeNull();
      expect(screen.queryByRole("button", { name: "About Tax region" })).toBeNull();
    });

    it("shows the empty state from the root profile when there is no loader data", async () => {
      const { DEFAULT_PROFILE } =
        await vi.importActual<typeof import("~/hooks/useUserProfile")>("~/hooks/useUserProfile");
      testLoaderData = undefined;
      testProfileData = { ...DEFAULT_PROFILE, isSalarySacrificeEmployerNi: null };
      render(<PensionContainer />);
      expect(screen.getByRole("heading", { level: 2, name: "No pension pots yet" })).toBeDefined();
    });

    it("gives the take-home tool the latest saved facts after the loader changes", () => {
      useFixture(FILLED);
      const view = render(<PensionContainer />);
      openZone();
      expect(zone().textContent).not.toContain("Add your employment type");
      useFixture({ ...FILLED, userProfile: { ...FILLED.userProfile, employmentType: null } });
      view.rerender(<PensionContainer />);
      expect(zone().textContent).toContain("Add your employment type");
    });

    it("adds the employer's National Insurance saving only with salary sacrifice and the employer passing it on", async () => {
      const { calculateEmployerNISavings, getCurrentUKTaxYear } =
        await import("@flump/finance-engine");
      // £50,000 at 5% sacrificed: 50,000 x 5 / 100 = 2,500 a year, all above the employer NI
      // threshold, so it saves employer NI at 15%: 2,500 x 0.15 = 375.
      expect(calculateEmployerNISavings(50_000, 2500, getCurrentUKTaxYear())).toBe(375);
      useFixture({
        ...defaultLoaderData,
        userProfile: { ...defaultProfileData, isSalarySacrificeEmployerNi: true },
      });
      const passed = render(<PensionContainer />);
      // You 2,500 + employer 3% = 1,500 + NI 375 = 4,375 a year; 4,375 / 12 = 364.58, plus the
      // current pot's £100 = 464.58, shown as £465.
      expect(strip()?.textContent).toContain("Going in each month£465");
      passed.unmount();
      useFixture({
        ...defaultLoaderData,
        userProfile: {
          ...defaultProfileData,
          isSalarySacrifice: false,
          isSalarySacrificeEmployerNi: true,
        },
      });
      render(<PensionContainer />);
      // No sacrifice, so no NI saving: (2,500 + 1,500) / 12 = 333.33, plus £100, about £433.
      expect(strip()?.textContent).toContain("Going in each month£433");
    });

    it("treats a saved salary of 0 as no salary", () => {
      useFixture({
        accounts: [],
        accountDetails: [],
        userProfile: { ...FILLED.userProfile, annualSalary: 0 },
      });
      render(<PensionContainer />);
      expect(screen.getByRole("heading", { level: 2, name: "No pension pots yet" })).toBeDefined();
    });

    it("asks for the rates when either one is not set", () => {
      for (const rates of [
        { pensionPercent: 5, pensionEmployerPercent: null },
        { pensionPercent: null, pensionEmployerPercent: 3 },
      ]) {
        loadFixture({ ...FILLED, userProfile: { ...FILLED.userProfile, ...rates } });
        const view = render(<PensionContainer />);
        expect(view.container.textContent).toContain(
          "Add your contribution rates to see what goes in each month",
        );
        expect(strip()).toBeNull();
        view.unmount();
      }
    });

    it("with no salary, shows the payments into current pots, or a prompt when there are none", () => {
      useFixture({
        ...defaultLoaderData,
        userProfile: {
          ...defaultProfileData,
          annualSalary: null,
          pensionPercent: null,
          pensionEmployerPercent: null,
        },
      });
      const paying = render(<PensionContainer />);
      // Only the current pot's £100 counts; the past pot's £50 does not, and no rate is asked for.
      expect(strip()?.textContent).toContain("Going in each month£100");
      expect(paying.container.textContent).not.toContain("Add your contribution rates");
      paying.unmount();
      useFixture({ ...FILLED, userProfile: { ...FILLED.userProfile, annualSalary: null } });
      const none = render(<PensionContainer />);
      expect(none.container.textContent).toContain(
        "Add your salary to see what goes in each month",
      );
      expect(none.container.textContent).not.toContain("£0");
    });

    it("leaves what is paid in out of the rules when the rates are not set", () => {
      useFixture({
        ...FILLED,
        userProfile: { ...FILLED.userProfile, pensionPercent: null, pensionEmployerPercent: null },
      });
      render(<PensionContainer />);
      fireEvent.click(screen.getByRole("button", { name: "UK pension rules" }));
      expect(screen.getByTestId("pension-rules").textContent).not.toContain("a year is paid in");
    });

    it("shows the latest loader data after it changes", async () => {
      useFixture(FILLED);
      const view = render(<PensionContainer />);
      useFixture({
        accounts: [
          ...FILLED.accounts,
          {
            id: "w2",
            name: "Old pot",
            type: "Pension",
            balance: 4000,
            interestRate: null,
            monthlyContribution: 25,
            isCurrent: true,
          },
        ],
        accountDetails: [],
        userProfile: {
          ...FILLED.userProfile,
          annualSalary: 110_000,
          pensionPercent: 0,
          pensionEmployerPercent: 5,
          taxRegion: "SCOTLAND",
        },
      });
      view.rerender(<PensionContainer />);
      // 96,000 + 4,000 = £100,000 in the pots. The saved figure fades before it swaps (STYLE-GUIDE
      // 11.1).
      await waitFor(() =>
        expect(document.querySelector("[data-tone='hero']")?.textContent).toContain("£100,000"),
      );
      // Employer 5% of 110,000 = 5,500 a year, 458.33 a month, plus the new pot's £25: about £483.
      expect(strip()?.textContent).toContain("Going in each month£483");
      // 110,000 with nothing sacrificed is inside the £100,000 band, with the saved region.
      expect(document.getElementById("pension-trap-note")).not.toBeNull();
      expect(screen.queryByRole("button", { name: "About Tax region" })).toBeNull();
      expect(
        screen.getByRole("region", { name: "Your pots" }).querySelectorAll("[data-list-row]"),
      ).toHaveLength(2);
      openZone();
      expect(slider("Your contribution").value).toBe("0");
    });
  });

  describe("saving your details", () => {
    beforeEach(() => mockUpdateProfile.mockClear());

    it("saves no salary when the salary is left blank", async () => {
      edit();
      fireEvent.change(screen.getByLabelText(/Yearly salary before tax/), {
        target: { value: "" },
      });
      const sent = await save();
      expect(sent).not.toHaveProperty("annualSalary");
    });

    it("saves a blank employee rate as not set and a typed employer rate as typed", async () => {
      edit();
      fireEvent.change(screen.getByLabelText(/Your contribution/), { target: { value: "" } });
      fireEvent.change(screen.getByLabelText(/Employer contribution/), {
        target: { value: "3.5" },
      });
      const sent = await save();
      expect(sent.pensionPercent).toBeNull();
      expect(sent.pensionEmployerPercent).toBe(3.5);
    });

    it("saves employer National Insurance as off when only salary sacrifice is ticked", async () => {
      useFixture({
        ...defaultLoaderData,
        userProfile: { ...defaultProfileData, isSalarySacrifice: null },
      });
      edit();
      fireEvent.click(screen.getByLabelText(/Paid by salary sacrifice/i));
      const sent = await save();
      expect(sent.isSalarySacrifice).toBe(true);
      expect(sent.isSalarySacrificeEmployerNi).toBe(false);
    });
  });

  describe("scrolling and the add pot dialog", () => {
    it("does not scroll or move focus without the #pension-details link", async () => {
      const scrolled: Array<string> = [];
      Element.prototype.scrollIntoView = function (this: Element) {
        scrolled.push(this.id);
      };
      useFixture(FILLED);
      render(<PensionContainer />);
      await nextFrame();
      await nextFrame();
      expect(scrolled).not.toContain("pension-details");
      expect(document.activeElement?.id).not.toBe("pension-details-title");
    });

    it("scrolls to the details when the link arrives after the page has opened", async () => {
      const scrolled: Array<string> = [];
      Element.prototype.scrollIntoView = function (this: Element) {
        scrolled.push(this.id);
      };
      useFixture(FILLED);
      const view = render(<PensionContainer />);
      mockHash = "#pension-details";
      try {
        view.rerender(<PensionContainer />);
        await vi.waitFor(() => expect(scrolled).toContain("pension-details"));
      } finally {
        mockHash = "";
      }
    });

    it("follows the #pension-details link without error when nothing is saved yet", async () => {
      const errors: Array<unknown> = [];
      const onError = (event: ErrorEvent) => errors.push(event.error);
      window.addEventListener("error", onError);
      mockHash = "#pension-details";
      try {
        loadFixture({ accounts: [], accountDetails: [], userProfile: { annualSalary: null } });
        render(<PensionContainer />);
        await nextFrame();
        await nextFrame();
        expect(errors).toEqual([]);
        expect(
          screen.getByRole("heading", { level: 2, name: "No pension pots yet" }),
        ).toBeDefined();
      } finally {
        mockHash = "";
        window.removeEventListener("error", onError);
      }
    });

    it("scrolls to the scenario zone each time Model this contribution is pressed", () => {
      useFixture({
        ...FILLED,
        userProfile: {
          ...FILLED.userProfile,
          annualSalary: 110_000,
          pensionPercent: 5,
          pensionEmployerPercent: 4,
        },
      });
      render(<PensionContainer />);
      const scrolled: Array<string> = [];
      Element.prototype.scrollIntoView = function (this: Element) {
        scrolled.push(this.id);
      };
      fireEvent.click(screen.getByRole("button", { name: "Model this contribution" }));
      fireEvent.click(screen.getByRole("button", { name: "Model this contribution" }));
      expect(scrolled.filter((id) => id === "pension-scenario-zone")).toHaveLength(2);
    });

    it("puts Add pension pot on Your pots from md, and none in the header", () => {
      useFixture(FILLED);
      render(<PensionContainer />);
      const inSection = within(screen.getByTestId("pension-details-header")).getByRole("button", {
        name: "Add pension pot",
      });
      expect(inSection.id).toBe("pension-add-pot");
      expect(inSection.getAttribute("data-variant")).toBe("primary");
      expect(inSection.closest("[data-shown-at]")?.getAttribute("data-shown-at")).toBe("md-up");
      // Below md the phone quick actions menu has it: the page draws no copy of its own.
      expect(screen.queryByTestId("pension-add-pot-phone")).toBeNull();
      expect(screen.getAllByRole("button", { name: "Add pension pot" })).toHaveLength(1);
    });

    it("opens the add pot dialog from the ?add=1 deep link, filled or empty", () => {
      search.params = new URLSearchParams("add=1");
      try {
        useFixture(FILLED);
        const { unmount } = render(<PensionContainer />);
        expect(screen.getByRole("dialog", { name: "Add a pension pot" })).toBeDefined();
        expect(search.set).toHaveBeenCalledTimes(1);
        unmount();
        useFixture({
          accounts: [],
          accountDetails: [],
          userProfile: { annualSalary: null, setupChecklistCompletedSteps: ["pension"] },
        });
        render(<PensionContainer />);
        expect(screen.getByRole("dialog", { name: "Add a pension pot" })).toBeDefined();
      } finally {
        search.params = new URLSearchParams();
      }
    });

    it("opens and closes the add pot dialog from the section button", () => {
      useFixture(FILLED);
      render(<PensionContainer />);
      expect(screen.queryByRole("dialog", { name: "Add a pension pot" })).toBeNull();
      fireEvent.click(screen.getByTestId("pension-add-pot"));
      const dialog = screen.getByRole("dialog", { name: "Add a pension pot" });
      fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
      expect(screen.queryByRole("dialog", { name: "Add a pension pot" })).toBeNull();
    });
  });

  describe("saved versus scenario", () => {
    beforeEach(() => {
      useFixture(FILLED);
      mockSubmit.mockClear();
      mockUpdateProfile.mockClear();
    });

    it("changing every scenario input leaves the hero, strip and details alone and makes no request", () => {
      const fetchSpy = vi.fn();
      vi.stubGlobal("fetch", fetchSpy);
      render(<PensionContainer />);
      const before = savedText();
      openZone();
      fireEvent.change(slider("Your contribution"), { target: { value: "12" } });
      expect(savedText()).toBe(before);
      expect(
        (screen.getByRole("button", { name: "Reset to saved figures" }) as HTMLButtonElement)
          .disabled,
      ).toBe(false);
      expect(mockSubmit).not.toHaveBeenCalled();
      expect(mockUpdateProfile).not.toHaveBeenCalled();
      expect(fetchSpy).not.toHaveBeenCalled();
      vi.unstubAllGlobals();
    });

    it("is one take-home tool with one input, seeded from the saved contribution, and resets", () => {
      render(<PensionContainer />);
      openZone();
      expect(screen.queryByRole("tab")).toBeNull();
      expect(within(zone()).getAllByRole("slider")).toHaveLength(1);
      expect(slider("Your contribution").value).toBe("8");
      fireEvent.change(slider("Your contribution"), { target: { value: "12" } });
      expect(within(zone()).getByText("Change in take-home pay")).toBeDefined();
      fireEvent.click(screen.getByRole("button", { name: "Reset to saved figures" }));
      expect(slider("Your contribution").value).toBe("8");
    });

    it("puts the saved details before the scenario zone, and the zone holds no hero", () => {
      render(<PensionContainer />);
      const details = document.getElementById("pension-details") as HTMLElement;
      expect(
        details.compareDocumentPosition(zone()) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(zone().querySelectorAll("[data-tone='hero']")).toHaveLength(0);
    });

    it("has no Sync to profile or Apply control anywhere", () => {
      render(<PensionContainer />);
      expect(screen.queryByText(/sync/i)).toBeNull();
      expect(screen.queryByRole("button", { name: /apply/i })).toBeNull();
    });
  });
});

/** The page for a self-employed person with one SIPP. */
const showSelfEmployed = (
  annualSalary: number | null,
  monthlyContribution: number,
  percent = 0,
) => {
  testProfileData = {
    annualSalary,
    employmentType: "self-employed",
    taxRegion: "ENGLAND",
    pensionPercent: percent,
    setupChecklistCompletedSteps: ["pension"],
  };
  testLoaderData = {
    accounts: [{ id: "s1", name: "SIPP", type: "Pension", balance: 30_000, monthlyContribution }],
    accountDetails: [],
    userProfile: testProfileData,
  };
  return render(<PensionContainer />);
};

/** Decision 2026-12-24-pension-page-self-employed: amounts on the pots, and no employer. */
describe("PensionContainer, self-employed", () => {
  beforeEach(() => {
    mockHash = "";
  });

  it("shows what goes into the pots and says nothing about an employer or a rate", () => {
    const { container } = showSelfEmployed(60_000, 250);
    expect(screen.getAllByText("Payments into your pots").length).toBeGreaterThan(0);
    expect(container.textContent).toContain("£250");
    expect(container.textContent).not.toMatch(/employer|salary sacrifice/i);
    expect(screen.queryByText("Salary and contributions")).toBeNull();
    expect(screen.getByRole("heading", { name: "Your income" })).toBeDefined();
  });

  it("no payment on a pot: asks for one, never for rates", () => {
    showSelfEmployed(60_000, 0);
    expect(
      screen.getAllByText("Enter what goes into a pot each month to see it here").length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByRole("link", { name: "Go to your pots" }).length).toBeGreaterThan(0);
  });

  it("the add form does not mention contributions from a salary", async () => {
    showSelfEmployed(60_000, 250);
    fireEvent.click(screen.getAllByRole("button", { name: "Add pension pot" })[0]);
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("If you pay £80 and the provider adds £20, enter £100.");
    expect(dialog.textContent).not.toContain("contributions from salary");
  });

  it("a rate in the profile is left out, and the page says so", () => {
    showSelfEmployed(60_000, 250, 5);
    expect(screen.getByText(/The 5% contribution in your profile is left out here/)).toBeDefined();
  });

  it("£110,000 with £500 a month: Model this contribution fills in £667", () => {
    // 110,000 - 6,000 = 104,000: 4,000 more with the top-up is 3,200 paid, 267 a month, on top of
    // the 400 paid now.
    showSelfEmployed(110_000, 500);
    expect(
      screen.getByText(/an extra £4,000 a year into your pension brings it back to that line/),
    ).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Model this contribution" }));
    expect(screen.getByLabelText<HTMLInputElement>("You pay in each month").value).toBe("667");
  });
});
