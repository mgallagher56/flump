import { EDITOR, WIZARD } from "@flump/copy/budget";
import { SECTION_OPEN_STORAGE_KEY } from "@repo/ui";
import { countFigures, expectPageRules } from "@repo/ui/testing";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  fetchAddCategoryModal,
  fetchedAddCategoryModal,
} from "~/features/budget/components/AddCategoryModal/addCategoryModalFile";
import {
  fetchBreathingRoomChoicesForm,
  fetchedBreathingRoomChoicesForm,
} from "~/features/budget/components/BreathingRoomChoicesForm/breathingRoomChoicesFormFile";
import {
  fetchBudgetEditor,
  fetchedBudgetEditor,
} from "~/features/budget/components/BudgetEditor/budgetEditorFile";
import {
  fetchBudgetSetupWizard,
  fetchedBudgetSetupWizard,
} from "~/features/budget/components/BudgetSetupWizard/budgetSetupWizardFile";
import { fetchChildcareEntryDialog } from "~/features/budget/components/ChildcareEntryDialog/childcareEntryDialogFile";

const mockUpdateProfile = vi.fn().mockResolvedValue({});
const mockRevalidate = vi.fn();
const mockMarkChecklistStep = vi.fn().mockResolvedValue({});

let mockSearchParams = new URLSearchParams();
const mockSetSearchParams = vi.fn();

let mockLoaderData: any = {
  accounts: [
    { id: "acc-1", name: "Monzo", type: "Current", balance: 4500 },
    { id: "acc-2", name: "Halifax Mortgage", type: "Mortgage", balance: -210_000 },
  ],
  accountDetails: [{ account_id: "acc-1", month: 5, year: 2026, value: 4500 }],
  budgetEntries: [],
  userProfile: {
    customBudgetCategories: ["subscriptions"],
    hasResetFinancialData: true,
    monthlyTakeHome: 3500,
  },
};

const mockProfileData = {
  customBudgetCategories: ["subscriptions"],
  hasResetFinancialData: true,
};

vi.mock("react-router", () => ({
  Link: ({ children, to, ...rest }: { children: ReactNode; to: string }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
  useLoaderData: () => mockLoaderData,
  useNavigate: () => vi.fn(),
  // Saved writes reload saved data (audit slice 8).
  useRevalidator: () => ({ revalidate: mockRevalidate, state: "idle" }),
  useSearchParams: () => [mockSearchParams, mockSetSearchParams],
  // The wizard asks before a route change while something is unsaved; no route changes here.
  useBlocker: () => ({ state: "unblocked" }),
}));

vi.mock("~/hooks/useUserProfile", async (importOriginal) => {
  const actual = await importOriginal<typeof import("~/hooks/useUserProfile")>();
  return {
    ...actual,
    useUserProfile: () => ({
      profile: mockProfileData,
      updateProfile: mockUpdateProfile,
      markChecklistStep: mockMarkChecklistStep,
    }),
  };
});

// Pass-through spies, so a test can make one request fail without stubbing the transport.
vi.mock("~/services/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("~/services/api-client")>();
  return {
    ...actual,
    apiFetch: vi.fn(actual.apiFetch),
    apiFetchAll: vi.fn(actual.apiFetchAll),
  };
});

vi.mock("~/utils/utils", () => ({
  currentMonth: 6,
  currentYear: 2026,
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

import type { FeatureKey } from "@flump/api-contract";
import { budgetMonthLabel } from "@flump/copy/budget";
import { addBudgetMonths } from "@flump/finance-engine";
import { getUkMonth } from "@flump/finance-engine/budget";
import { ToastProvider } from "@repo/ui";
import {
  openBudgetWithChildcare,
  peekChildcareHandOver,
} from "~/features/budget/childcareHandOver";
import { SIGNED_EXAMPLE } from "~/features/household/components/HouseholdBudgetView/HouseholdBudgetView.fixtures";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { apiFetch, apiFetchAll } from "~/services/api-client";
import { BackendError, kindFromStatus } from "~/services/backend-error";
import { expectNotSaved, InExample } from "~/testUtils/inExample";
import { OutsideUk } from "~/testUtils/outsideUk";
import type { BudgetEntry } from "~/types/budget";
import type { RolloutFeatures } from "~/utils/rollout";
import BudgetContainer from "./BudgetContainer";

const baseLoaderData = mockLoaderData;

/** The `name` of a sent body, when it has one. */
const nameOf = (body: unknown): string | undefined =>
  typeof body === "object" && body !== null && "name" in body && typeof body.name === "string"
    ? body.name
    : undefined;

const row = (overrides: Partial<BudgetEntry>) => ({
  id: "b-1",
  userId: "u1",
  name: "Mortgage",
  category: "housing",
  amount: 1200,
  frequency: "monthly",
  isIncome: false,
  isPrimaryIncome: false,
  isEssential: true,
  notes: null,
  isDefault: false,
  createdAt: "",
  updatedAt: "",
  ...overrides,
});

const withBudget = [
  row({}),
  row({
    id: "b-2",
    name: "Salary",
    category: "income",
    amount: 4000,
    isIncome: true,
    isPrimaryIncome: true,
    isEssential: false,
  }),
  row({ id: "b-3", name: "Eating out", category: "expenses", amount: 300, isEssential: false }),
];

/** £7,600 to draw on over the £1,200 mortgage, the one essential, and the person's own target. */
const loadTarget = (breathingRoomTargetMonths: number | null): void => {
  mockLoaderData = {
    ...baseLoaderData,
    accounts: [{ id: "acc-s", name: "Savings", type: "Saving", balance: 7600 }],
    accountDetails: [],
    budgetEntries: withBudget,
    userProfile: { ...baseLoaderData.userProfile, breathingRoomTargetMonths },
  };
};
const renderWithAreas = (features: RolloutFeatures) =>
  render(
    <RolloutFeaturesContext.Provider value={features}>
      <BudgetContainer />
    </RolloutFeaturesContext.Provider>,
  );
const roomSummary = () => screen.getByTestId("breathing-room-summary").textContent;

const withDuplicate = () => ({
  ...baseLoaderData,
  accounts: [
    ...baseLoaderData.accounts,
    {
      id: "acc-3",
      name: "Car loan",
      type: "Loan",
      balance: -5000,
      interestRate: 7.9,
      monthlyContribution: 265,
    },
  ],
  budgetEntries: [
    ...withBudget,
    row({ id: "b-4", name: "Car loan payment", category: "bills", amount: 265 }),
  ],
});

const withHousing = (housingStatus: string | null, monthlyHousingCost?: number) => ({
  ...baseLoaderData,
  budgetEntries: withBudget,
  userProfile: {
    ...baseLoaderData.userProfile,
    annualSalary: 40_000,
    employmentType: "employed",
    pensionPercent: 5,
    isSalarySacrifice: false,
    housingStatus,
    monthlyHousingCost,
  },
});

const strip = () => screen.getByTestId("hero-figure").parentElement?.textContent;

const saved = () => screen.getByTestId("hero-figure").textContent;

const posted = () =>
  vi
    .mocked(apiFetch)
    .mock.calls.filter(([url, init]) => url === "/budget-entries" && init?.method === "POST")
    .map(([, init]) => init?.body as Record<string, unknown>);

const addInEditor = (slug: string, name: string, amount: string) => {
  fireEvent.click(screen.getByTestId(`budget-editor-open-add-${slug}`));
  fireEvent.change(screen.getByTestId(`budget-editor-new-name-${slug}`), {
    target: { value: name },
  });
  const field = screen.getByTestId(`budget-editor-new-amount-${slug}`);
  fireEvent.focus(field);
  fireEvent.change(field, { target: { value: amount } });
  fireEvent.click(screen.getByTestId(`budget-editor-add-${slug}`));
};

const pressEdit = () => fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
const pressAdd = () => fireEvent.click(screen.getByTestId("add-common-items-btn"));

// The real file, spied on so the tests of a slow or failed fetch can hold it back.
vi.mock(
  "~/features/budget/components/BudgetSetupWizard/budgetSetupWizardFile",
  async (original) => {
    const file =
      await original<
        typeof import("~/features/budget/components/BudgetSetupWizard/budgetSetupWizardFile")
      >();
    return {
      fetchBudgetSetupWizard: vi.fn(file.fetchBudgetSetupWizard),
      fetchedBudgetSetupWizard: vi.fn(file.fetchedBudgetSetupWizard),
    };
  },
);

vi.mock(
  import("~/features/budget/components/BudgetEditor/budgetEditorFile"),
  async (importOriginal) => {
    const file = await importOriginal();
    return {
      fetchBudgetEditor: vi.fn(file.fetchBudgetEditor),
      fetchedBudgetEditor: vi.fn(file.fetchedBudgetEditor),
    };
  },
);

vi.mock(
  import("~/features/budget/components/BreathingRoomChoicesForm/breathingRoomChoicesFormFile"),
  async (importOriginal) => {
    const file = await importOriginal();
    return {
      fetchBreathingRoomChoicesForm: vi.fn(file.fetchBreathingRoomChoicesForm),
      fetchedBreathingRoomChoicesForm: vi.fn(file.fetchedBreathingRoomChoicesForm),
    };
  },
);

// The real file, spied on so a test can make its fetch fail.
vi.mock("~/features/budget/components/AddCategoryModal/addCategoryModalFile", async (original) => {
  const file =
    await original<
      typeof import("~/features/budget/components/AddCategoryModal/addCategoryModalFile")
    >();
  return {
    fetchAddCategoryModal: vi.fn(file.fetchAddCategoryModal),
    fetchedAddCategoryModal: vi.fn(file.fetchedAddCategoryModal),
  };
});

vi.mock(
  "~/features/budget/components/ChildcareEntryDialog/childcareEntryDialogFile",
  async (original) => {
    const file =
      await original<
        typeof import("~/features/budget/components/ChildcareEntryDialog/childcareEntryDialogFile")
      >();
    return { fetchChildcareEntryDialog: vi.fn(file.fetchChildcareEntryDialog) };
  },
);

// They have arrived, as they have soon after the page draws.
beforeAll(async () => {
  await fetchAddCategoryModal();
  await fetchBudgetSetupWizard();
  await fetchBreathingRoomChoicesForm();
  await fetchBudgetEditor();
});

/** The page with these rollout areas on (null: not read), for a person in the UK or outside it. */
const showBudget = (features: ReadonlyArray<FeatureKey> | null, outsideUk = false) =>
  render(
    <RolloutFeaturesContext.Provider value={features}>
      <BudgetContainer />
    </RolloutFeaturesContext.Provider>,
    outsideUk ? { wrapper: OutsideUk } : undefined,
  );

/** Money in is 4,000: rent of 1,200 leaves plenty, rent of 4,900 leaves the month short. */
const budgetWithRent = (amount: number) =>
  withBudget.map((entry) => (entry.category === "housing" ? { ...entry, amount } : entry));

describe("BudgetContainer", () => {
  beforeEach(() => {
    // Each test starts from the sections' defaults, not one an earlier test opened.
    localStorage.removeItem(SECTION_OPEN_STORAGE_KEY);
    vi.clearAllMocks();
    mockLoaderData = baseLoaderData;
    mockSearchParams = new URLSearchParams();
    vi.stubGlobal("ENV", { VITE_API_URL: "https://api.example.test" });
    global.fetch = vi.fn<typeof fetch>().mockImplementation(
      async () =>
        new Response(
          JSON.stringify([
            {
              id: "b-1",
              name: "Rent",
              category: "housing",
              amount: 1200,
              frequency: "monthly",
              isIncome: false,
            },
          ]),
          { status: 200 },
        ),
    );
  });

  it("with no budget: one Add common budget items button, one prompt, no hero and no notice", () => {
    const { container } = render(<BudgetContainer />);
    expect(screen.getByRole("heading", { level: 1, name: "Your budget" })).toBeDefined();
    // One call to action, named as on the filled page; no header action (P52).
    const buttons = screen.getAllByRole("button", { name: /budget|common/i });
    expect(buttons.map((b) => b.textContent)).toEqual(["Add common budget items"]);
    expect(screen.queryByTestId("setup-wizard-btn")).toBeNull();
    expect(screen.getByText("No budget yet")).toBeDefined();
    expect(container.querySelector('[data-tone="hero"]')).toBeNull();
    expect(screen.queryByTestId("budget-tab-subscriptions")).toBeNull();
    // Debt help is the same line for every user.
    expect(screen.getByRole("link", { name: /MoneyHelper/ })).toBeDefined();
    expectPageRules(container, { maxFigures: 4, maxNotSet: 1, projectionNotices: 0 });
  });

  it("with a budget: Edit budget, the hero and 2 KPIs first, one list, one zone with the notice", () => {
    mockLoaderData = { ...baseLoaderData, budgetEntries: withBudget };
    const { container } = render(<BudgetContainer />);
    expect(screen.getByRole("button", { name: "Edit budget" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Set up your budget" })).toBeNull();
    const hero = screen.getByTestId("hero-figure");
    expect(hero.textContent).toContain("Left over");
    expect(hero.textContent).not.toContain("each month");
    // 4,000 - 1,200 - 300
    expect(hero.querySelector('[data-figure="budget.surplus"]')?.textContent).toBe("£2,500");
    // First view: the hero's one figure (no safe to spend line) and the strip of 2.
    expect(countFigures(hero)).toBe(1);
    expect(hero.querySelector('[data-figure="safeToSpend.monthly"]')).toBeNull();
    const firstView = hero.parentElement as HTMLElement;
    expect(within(firstView).getByText("Money in")).toBeDefined();
    expect(within(firstView).getByText("Going out")).toBeDefined();
    expect(within(firstView).queryByText("Breathing room")).toBeNull();
    expect(within(firstView).queryByText("Bills and essentials")).toBeNull();
    expect(within(firstView).queryByText("Flexible spending")).toBeNull();
    expectPageRules(firstView, { maxFigures: 4, maxNotSet: 1 });
    // Income is money in, not somewhere money goes.
    expect(screen.getByRole("heading", { name: "Where your money goes" })).toBeDefined();
    expect(screen.queryByTestId("budget-category-income")).toBeNull();
    // No donut, no pill nav, no fixed and flexible cards, no separate details card.
    expect(screen.queryByRole("figure", { name: /Expense breakdown/ })).toBeNull();
    expect(screen.queryByRole("navigation", { name: "Budget sections" })).toBeNull();
    expect(screen.queryByText("Fixed and flexible")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Your details" })).toBeNull();
    // Categories are added in Edit budget, so the read-only list has no Add category.
    expect(screen.queryByRole("button", { name: "Add category" })).toBeNull();
    // Breathing room and its what-if are one section, closed to a summary that keeps the saved
    // figure (collapsible sections spec, choices B and C, 9 Dec 2026).
    const section = screen.getByRole("button", { name: "How long your money lasts" });
    expect(section.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByTestId("breathing-room-summary").textContent).toMatch(/^Breathing room: /);
    fireEvent.click(section);
    // The zone starts closed below the saved Breathing room figure, with a one-line summary
    // (owner item 4, UX S11).
    const drawer = screen.getByRole("button", {
      name: "Show estimate: redundancy pay, a spending cut",
    });
    expect(drawer.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByTestId("runway-result")).toBeNull();
    expect(screen.getByText(/^Starting from your savings of/)).toBeDefined();
    fireEvent.click(drawer);
    expect(drawer.getAttribute("aria-expanded")).toBe("true");
    const zone = screen.getByRole("region", { name: "Estimate a change" });
    // Breathing room is a saved figure: one result card, outside the zone, which sits under it in
    // the same section (owner ruling 15 November 2026, UX-GUIDELINES S10, spec choice C).
    const room = screen.getByRole("region", { name: "How long your money lasts" });
    expect(room.contains(zone)).toBe(true);
    expect(within(room).getAllByRole("group", { name: "Breathing room" })).toHaveLength(1);
    // The saved card and the illustration's card, nothing more.
    expect(within(room).getAllByRole("group")).toHaveLength(2);
    // h2 section, h3 what-if under it.
    expect(
      within(room).getByRole("heading", { level: 2, name: "How long your money lasts" }),
    ).toBeDefined();
    expect(
      within(room).getByRole("heading", { level: 3, name: "Estimate a change" }),
    ).toBeDefined();
    expect(room.querySelector('[data-figure="monthsOfCover"]')).not.toBeNull();
    expect(zone.querySelector('[data-figure="monthsOfCover"]')).toBeNull();
    // The zone shows only the illustrated result, in its one result card, after the saved section.
    expect(within(zone).getAllByRole("group")).toHaveLength(1);
    expect(
      within(zone).getByRole("group", { name: "Breathing room in this illustration" }),
    ).toBeDefined();
    expect(room.compareDocumentPosition(zone) & 4).toBeTruthy();
    expect(screen.getByRole("link", { name: /MoneyHelper/ })).toBeDefined();
    expectPageRules(container, { maxNotSet: 1, projectionNotices: 1 });
    // The hero and strip come before the list and the zone, and nothing sits above the h1.
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1.compareDocumentPosition(hero) & 4).toBeTruthy();
  });

  it("with take-home pay unknown, left over starts from the typed income line", () => {
    mockLoaderData = {
      ...baseLoaderData,
      userProfile: { ...baseLoaderData.userProfile, monthlyTakeHome: null },
      budgetEntries: withBudget,
    };
    render(<BudgetContainer />);
    const hero = screen.getByTestId("hero-figure");
    // Left over: 4,000 - 1,200 - 300 = 2,500, from the typed income.
    expect(hero.querySelector('[data-figure="budget.surplus"]')?.textContent).toBe("£2,500");
    expect(hero.textContent).not.toMatch(/Add your salary/);
  });

  it("with no budget, the empty state's only controls work: no hero link and no strip prompt", () => {
    render(<BudgetContainer />);
    // Neither the hero nor the strip shows before there is a budget, so the empty state's button
    // is the page's one way in (P52).
    expect(screen.queryByTestId("hero-figure")).toBeNull();
    expect(screen.queryByText(/Add your income and spending/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Set up your budget" })).toBeNull();
    expect(screen.getByRole("button", { name: "Add common budget items" })).toBeDefined();
  });

  describe("the Help with living costs note", () => {
    const TITLE = "Help with living costs";
    it("is the same for a budget with money left, a short one and none, above the debt line", async () => {
      const notes: Array<{ outerHTML: string; next?: string | null; surplus?: string | null }> = [];
      for (const budgetEntries of [budgetWithRent(1200), budgetWithRent(4900), []]) {
        mockLoaderData = {
          ...baseLoaderData,
          userProfile: { ...baseLoaderData.userProfile, monthlyTakeHome: null },
          budgetEntries,
        };
        const { unmount } = showBudget(["budget", "helpSignposts"]);
        const note = await screen.findByRole("region", { name: TITLE });
        const surplus = document.querySelector('[data-figure="budget.surplus"]')?.textContent;
        // The debt line is the very next thing on the page, and keeps its own words.
        const next = note.nextElementSibling?.textContent;
        const { outerHTML } = note;
        unmount();
        notes.push({ outerHTML, next, surplus });
      }
      expect(notes[0]?.surplus).toBe("£2,500");
      expect(notes[1]?.surplus).toMatch(/1,200/);
      expect(notes[2]?.surplus).toBeUndefined();
      expect(new Set(notes.map(({ outerHTML }) => outerHTML)).size).toBe(1);
      for (const { next } of notes) {
        expect(next).toBe("Free debt help is available from MoneyHelper (opens in a new tab).");
      }
    });

    it("stays while the budget is edited", async () => {
      mockLoaderData = { ...baseLoaderData, budgetEntries: withBudget };
      showBudget(["budget", "helpSignposts"]);
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      expect(await screen.findByRole("region", { name: TITLE })).toBeDefined();
    });

    it("is hidden while its area is off or unknown, and outside the UK", async () => {
      mockLoaderData = { ...baseLoaderData, budgetEntries: withBudget };
      // Shown once first, so its file has arrived and only the area or the country can hide it.
      const shown = showBudget(["budget", "helpSignposts"]);
      await screen.findByRole("region", { name: TITLE });
      shown.unmount();
      for (const [features, outsideUk] of [
        [["budget"], false],
        [null, false],
        [["budget", "helpSignposts"], true],
      ] as const) {
        const { unmount } = showBudget(features, outsideUk);
        expect(screen.queryByText(TITLE)).toBeNull();
        expect(screen.getByRole("heading", { level: 1 })).toBeDefined();
        unmount();
      }
    });
  });

  it("opens a category's entries from its row, read only: editing lives in Edit budget", () => {
    mockLoaderData = { ...baseLoaderData, budgetEntries: withBudget };
    render(<BudgetContainer />);
    // A category with no amount is not listed (owner item 33a).
    expect(screen.queryByTestId("budget-category-subscriptions")).toBeNull();
    fireEvent.click(screen.getByTestId("budget-category-housing"));
    const list = screen.getByRole("list", { name: "Housing entries" });
    expect(within(list).getByText("Mortgage")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Edit Mortgage" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add category" })).toBeNull();
    fireEvent.click(screen.getByTestId("budget-category-housing"));
    expect(screen.queryByRole("list", { name: "Housing entries" })).toBeNull();
  });

  it("in an example says nothing is saved, and opens no form", () => {
    mockLoaderData = { ...baseLoaderData, budgetEntries: withBudget };
    render(<BudgetContainer />, { wrapper: InExample });
    expectNotSaved(screen.getByRole("button", { name: "Edit budget" }));
    expectNotSaved(screen.getByTestId("add-common-items-btn"));
    expect(screen.queryByRole("button", { name: "Finish editing" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "What do you pay for?" })).toBeNull();
  });

  it("Edit budget edits the page in place, with no wizard, and Finish editing returns", async () => {
    mockLoaderData = { ...baseLoaderData, budgetEntries: withBudget };
    render(<BudgetContainer />);
    fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));

    // No wizard steps: the hero stays, the list and the scenario zone give way to the editor.
    expect(screen.queryByText(/Step 1 of/)).toBeNull();
    expect(screen.getByTestId("hero-figure")).toBeDefined();
    expect(screen.getByTestId("budget-editor")).toBeDefined();
    expect(screen.queryByTestId("budget-category-housing")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Where your money goes" })).toBeNull();
    expect(screen.queryByTestId("runway-outcome")).toBeNull();
    expect(screen.queryByRole("list", { name: "Budget steps" })).toBeNull();
    expect(screen.getByRole("heading", { level: 3, name: "Money in" })).toBeDefined();
    // Custom categories get a section too.
    expect(screen.getByRole("heading", { level: 3, name: "Subscriptions" })).toBeDefined();

    // A change saves where it sits.
    vi.mocked(apiFetch).mockResolvedValueOnce(row({ name: "Mortgage", amount: 1300 }));
    const amount = screen.getByTestId("budget-editor-amount-b-1");
    fireEvent.focus(amount);
    fireEvent.change(amount, { target: { value: "1300" } });
    fireEvent.blur(amount);
    await waitFor(() =>
      expect(apiFetch).toHaveBeenCalledWith(
        "/budget-entries/b-1",
        expect.objectContaining({ method: "PATCH", body: { amount: 1300 } }),
      ),
    );

    const finish = screen.getByTestId("finish-editing-btn");
    expect(finish.id).toBe("finish-editing-btn");
    expect(finish.textContent).toBe("Finish editing");
    expect(screen.getByTestId("budget-editor").contains(finish)).toBe(true);
    expect(screen.queryByTestId("setup-wizard-btn")).toBeNull();
    fireEvent.click(finish);
    expect(screen.queryByTestId("budget-editor")).toBeNull();
    expect(screen.getByTestId("budget-category-housing")).toBeDefined();
    // The pressed button is gone, so the focus is on the page's own edit button.
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Edit budget" }));
  });

  describe("Add common budget items", () => {
    /** The budget rows onboarding saves for a renter: take-home, rent and other spending. */
    const seeded = [
      row({
        id: "s-1",
        name: "Monthly Take-Home Income",
        category: "income",
        amount: 2500,
        isIncome: true,
      }),
      row({ id: "s-2", name: "Rent Payment", category: "housing", amount: 900 }),
      row({ id: "s-3", name: "General living and outgoings", category: "living", amount: 400 }),
    ];

    it("is the main action on Where your money goes, before Edit budget, from md", () => {
      mockLoaderData = { ...baseLoaderData, budgetEntries: seeded };
      render(<BudgetContainer />);
      const section = within(screen.getByTestId("budget-categories-header"));
      const add = section.getByRole("button", { name: "Add common budget items" });
      expect(add.id).toBe("add-common-items-btn");
      expect(add.getAttribute("data-variant")).toBe("primary");
      expect(add.closest("[data-shown-at]")?.getAttribute("data-shown-at")).toBe("md-up");
      const edit = section.getByRole("button", { name: "Edit budget" });
      // Reading order: the main action, then Edit budget.
      expect(add.compareDocumentPosition(edit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      // Below md the phone quick actions menu has it: the header draws no copy.
      expect(screen.queryByTestId("add-common-items-btn-phone")).toBeNull();
      fireEvent.click(add);
      expect(screen.getByRole("heading", { name: "What do you pay for?" })).toBeDefined();
      expect(screen.getByText("Step 1 of 7")).toBeDefined();
      expect(screen.getByRole("checkbox", { name: "Rent or mortgage" })).toHaveProperty(
        "disabled",
        true,
      );
    });

    it("adds only what is ticked, and changes no saved entry", async () => {
      mockLoaderData = { ...baseLoaderData, budgetEntries: seeded };
      const passThrough = vi.mocked(apiFetch).getMockImplementation();
      vi.mocked(apiFetch).mockImplementation(async (_path: string, init?: any) =>
        row({ id: `new-${init?.body?.name}`, ...init?.body }),
      );
      render(<BudgetContainer />);
      fireEvent.click(screen.getByTestId("add-common-items-btn"));
      for (const name of ["Council tax", "Groceries"]) {
        fireEvent.click(screen.getByRole("checkbox", { name }));
      }
      fireEvent.click(screen.getByRole("button", { name: "Add 2 items" }));
      await screen.findByText("Monthly Take-Home Income");
      const calls = vi.mocked(apiFetch).mock.calls;
      expect(calls.every(([, init]) => init?.method === "POST")).toBe(true);
      expect(calls.map(([, init]) => nameOf(init?.body))).toEqual(["Council Tax", "Groceries"]);
      if (passThrough) {
        vi.mocked(apiFetch).mockImplementation(passThrough);
      }
    });

    it("a failed add says some were not added, never that nothing has changed", async () => {
      mockLoaderData = { ...baseLoaderData, budgetEntries: seeded };
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      vi.mocked(apiFetch).mockRejectedValueOnce(new Error("offline"));
      render(<BudgetContainer />);
      fireEvent.click(screen.getByTestId("add-common-items-btn"));
      fireEvent.click(screen.getByRole("checkbox", { name: "Water" }));
      fireEvent.click(screen.getByRole("button", { name: "Add 1 item" }));
      expect(await screen.findByText(/^Some items were not added\./)).toBeDefined();
      expect(screen.queryByText(/Nothing has changed/)).toBeNull();
    });

    it("is not offered in the header when the budget is empty", () => {
      mockLoaderData = baseLoaderData;
      render(<BudgetContainer />);
      // The empty page has no header action; its one button is the empty state's (P52).
      expect(screen.queryByTestId("add-common-items-btn")).toBeNull();
      expect(screen.queryByTestId("add-common-items-btn-phone")).toBeNull();
    });

    it("does not name or offer council tax to a person in Ireland", () => {
      mockLoaderData = {
        ...baseLoaderData,
        budgetEntries: seeded,
      };
      render(<BudgetContainer />, { wrapper: OutsideUk });
      fireEvent.click(screen.getByTestId("add-common-items-btn"));
      expect(screen.getByRole("checkbox", { name: "Gas and electricity" })).toBeDefined();
      expect(screen.queryByRole("checkbox", { name: "Council tax" })).toBeNull();
    });

    it("?setup=common opens the add wizard on load for a saved budget", () => {
      mockLoaderData = { ...baseLoaderData, budgetEntries: seeded };
      mockSearchParams = new URLSearchParams("setup=common");
      render(<BudgetContainer />);
      expect(screen.getByRole("heading", { name: "What do you pay for?" })).toBeDefined();
      // The parameter is cleared without moving the reader to the top.
      expect(mockSetSearchParams).toHaveBeenCalledWith(expect.any(Function), {
        replace: true,
        preventScrollReset: true,
      });
    });

    it("?setup=common opens first-time setup on an empty budget", () => {
      mockSearchParams = new URLSearchParams("setup=common");
      render(<BudgetContainer />);
      expect(screen.getByText("Set up your budget", { selector: "h2" })).toBeDefined();
      expect(screen.getByText("Step 1 of 8")).toBeDefined();
    });

    it("?setup=common opens the wizard once: cancelling stays on the budget", () => {
      mockLoaderData = { ...baseLoaderData, budgetEntries: seeded };
      mockSearchParams = new URLSearchParams("setup=common");
      const { rerender } = render(<BudgetContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      rerender(<BudgetContainer />);
      expect(screen.queryByRole("heading", { name: "What do you pay for?" })).toBeNull();
      expect(screen.getByRole("button", { name: "Edit budget" })).toBeDefined();
    });

    it("?setup=common is cleared after it opens the wizard, keeping other params", () => {
      mockLoaderData = { ...baseLoaderData, budgetEntries: seeded };
      mockSearchParams = new URLSearchParams("setup=common&month=6");
      mockSetSearchParams.mockClear();
      render(<BudgetContainer />);
      expect(mockSetSearchParams).toHaveBeenCalledTimes(1);
      const [update, options] = mockSetSearchParams.mock.calls[0] as [
        (prev: URLSearchParams) => URLSearchParams,
        { replace?: boolean },
      ];
      expect(options).toMatchObject({ replace: true });
      // A reload then has no ?setup=common, so the wizard does not open again.
      expect(update(new URLSearchParams("setup=common&month=6")).toString()).toBe("month=6");
    });

    it("?add=1 (Add a budget expense) opens the editor with the everyday expenses add row open", () => {
      mockLoaderData = { ...baseLoaderData, budgetEntries: seeded };
      mockSearchParams = new URLSearchParams("add=1&month=6");
      mockSetSearchParams.mockClear();
      render(<BudgetContainer />);
      expect(screen.getByTestId("budget-editor")).toBeDefined();
      const names = document.querySelectorAll<HTMLInputElement>('[id^="budget-editor-new-name-"]');
      // One add row open, in everyday expenses (as on the app), with its name focused.
      expect(names).toHaveLength(1);
      expect(names[0]?.id).toBe("budget-editor-new-name-expenses");
      expect(document.activeElement).toBe(names[0]);
      // Dropped without moving the reader (useAddParam's own test checks the others are kept).
      expect(mockSetSearchParams).toHaveBeenCalledWith(expect.any(Function), {
        replace: true,
        preventScrollReset: true,
      });
    });

    it("?add=1 followed while the editor is open opens the everyday expenses add row", () => {
      mockLoaderData = { ...baseLoaderData, budgetEntries: seeded };
      const { rerender } = render(<BudgetContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      expect(document.querySelectorAll('[id^="budget-editor-new-name-"]')).toHaveLength(0);
      mockSearchParams = new URLSearchParams("add=1");
      rerender(<BudgetContainer />);
      const names = document.querySelectorAll<HTMLInputElement>('[id^="budget-editor-new-name-"]');
      expect(names).toHaveLength(1);
      expect(names[0]?.id).toBe("budget-editor-new-name-expenses");
      expect(document.activeElement).toBe(names[0]);
    });

    it("a second ?add=1 reopens the add row after it was cancelled", () => {
      mockLoaderData = { ...baseLoaderData, budgetEntries: seeded };
      mockSearchParams = new URLSearchParams("add=1");
      const { rerender } = render(<BudgetContainer />);
      expect(document.getElementById("budget-editor-new-name-expenses")).not.toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect(document.querySelectorAll('[id^="budget-editor-new-name-"]')).toHaveLength(0);
      // The parameter is dropped, then the link is followed again.
      mockSearchParams = new URLSearchParams();
      rerender(<BudgetContainer />);
      mockSearchParams = new URLSearchParams("add=1");
      rerender(<BudgetContainer />);
      expect(document.getElementById("budget-editor-new-name-expenses")).not.toBeNull();
    });

    it("?add=1 on an empty budget opens first-time setup, its one way in", () => {
      mockSearchParams = new URLSearchParams("add=1");
      render(<BudgetContainer />);
      expect(screen.queryByTestId("budget-editor")).toBeNull();
      expect(screen.getByText("Step 1 of 8")).toBeDefined();
    });

    it("?add=1 from the childcare calculator opens its entry filled in, on an empty budget too, once", async () => {
      openBudgetWithChildcare(vi.fn(), 401);
      mockSearchParams = new URLSearchParams("add=1");
      vi.mocked(apiFetch).mockResolvedValueOnce(
        row({ id: "c-1", name: "Childcare or nursery", category: "children", amount: 401 }),
      );
      render(<BudgetContainer />);
      const dialog = within(await screen.findByRole("dialog"));
      expect(dialog.getByLabelText<HTMLInputElement>(/Amount/).value).toBe("401");
      expect(screen.queryByText("Step 1 of 8")).toBeNull();
      expect(peekChildcareHandOver()).toBeUndefined();
      fireEvent.click(dialog.getByRole("button", { name: "Save" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(apiFetch).toHaveBeenCalledWith(
        "/budget-entries",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({ category: "children", amount: 401 }),
        }),
      );
      expect(document.getElementById("budget-category-children")).not.toBeNull();
    });

    it("says so and keeps the page when the calculator's form cannot be fetched", async () => {
      vi.mocked(fetchChildcareEntryDialog).mockRejectedValueOnce(new Error("offline"));
      openBudgetWithChildcare(vi.fn(), 401);
      mockLoaderData = { ...baseLoaderData, budgetEntries: seeded };
      mockSearchParams = new URLSearchParams("add=1");
      render(<BudgetContainer />);
      expect((await screen.findByRole("alert")).textContent).toContain(WIZARD.openFailed);
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(screen.getByRole("button", { name: "Edit budget" })).toBeDefined();
    });

    it("the editor opened as usual has no add row open", () => {
      mockLoaderData = { ...baseLoaderData, budgetEntries: seeded };
      render(<BudgetContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      expect(screen.getByTestId("budget-editor")).toBeDefined();
      expect(document.querySelectorAll('[id^="budget-editor-new-name-"]')).toHaveLength(0);
    });

    it("ignores any other ?setup= value", () => {
      mockLoaderData = { ...baseLoaderData, budgetEntries: seeded };
      mockSearchParams = new URLSearchParams("setup=other");
      mockSetSearchParams.mockClear();
      render(<BudgetContainer />);
      expect(screen.queryByText(/Step 1 of/)).toBeNull();
      expect(mockSetSearchParams).not.toHaveBeenCalled();
    });
  });

  describe("when the Add category form's file has not arrived", () => {
    const fetches: Array<{ arrive: () => Promise<void>; fail: () => Promise<void> }> = [];

    beforeEach(async () => {
      const form = await fetchAddCategoryModal();
      fetches.length = 0;
      vi.mocked(fetchedAddCategoryModal).mockReturnValue(null);
      vi.mocked(fetchAddCategoryModal).mockImplementation(
        async () =>
          await new Promise((resolve, reject) => {
            fetches.push({
              arrive: async () => await act(async () => resolve(form)),
              fail: async () => await act(async () => reject(new Error("offline"))),
            });
          }),
      );
      mockLoaderData = { ...baseLoaderData, budgetEntries: withBudget };
      render(<BudgetContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
    });
    afterEach(() => {
      vi.mocked(fetchedAddCategoryModal).mockReset();
      vi.mocked(fetchAddCategoryModal).mockReset();
    });

    it("a failure is said on the page, and pressing again opens it", async () => {
      pressAddCategory();
      await fetches[1]?.fail();
      expect(screen.getByRole("alert").textContent).toContain(WIZARD.openFailed);
      pressAddCategory();
      expect(screen.queryByText(WIZARD.openFailed)).toBeNull();
      await fetches[2]?.arrive();
      expect(screen.getByText("Add budget category")).toBeDefined();
    });

    it("a late one never opens, or fails, over what the person has gone on to", async () => {
      for (const settle of ["fail", "arrive"] as const) {
        pressAddCategory();
        fireEvent.click(document.querySelector("input") ?? document.body);
        await fetches.at(-1)?.[settle]();
        expect(screen.queryByText("Add budget category")).toBeNull();
        expect(screen.queryByRole("alert")).toBeNull();
      }
    });
  });

  describe("when the breathing room pop-up's file has not arrived", () => {
    afterEach(() => {
      vi.useRealTimers();
      vi.mocked(fetchedBreathingRoomChoicesForm).mockReset();
      vi.mocked(fetchBreathingRoomChoicesForm).mockReset();
    });

    it("the page says it is opening, then that it could not, and a second press opens it", async () => {
      const form = await fetchBreathingRoomChoicesForm();
      const waits: Array<PromiseWithResolvers<typeof form>> = [];
      vi.mocked(fetchedBreathingRoomChoicesForm).mockReturnValue(null);
      vi.mocked(fetchBreathingRoomChoicesForm).mockImplementation(async () => {
        const wait = Promise.withResolvers<typeof form>();
        waits.push(wait);
        return await wait.promise;
      });
      mockLoaderData = { ...baseLoaderData, budgetEntries: withBudget };
      vi.useFakeTimers();
      render(<BudgetContainer />);
      const pencil = screen.getByRole("button", { name: "Edit breathing room" });
      fireEvent.click(pencil);
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(screen.queryAllByText(WIZARD.opening)).toHaveLength(1);
      await act(async () => waits[1]?.reject(new Error("offline")));
      expect(screen.queryByText(WIZARD.opening)).toBeNull();
      expect(screen.getByRole("alert").textContent).toContain(WIZARD.openFailed);
      fireEvent.click(pencil);
      expect(screen.queryByText(WIZARD.openFailed)).toBeNull();
      await act(async () => waits[2]?.resolve(form));
      expect(screen.getByRole("dialog", { name: "Edit breathing room" }).id).toBe(
        "breathing-room-edit-dialog",
      );
    });
  });

  describe("when the editor's file has not arrived", () => {
    const fetches: Array<{ arrive: () => Promise<void>; fail: () => Promise<void> }> = [];

    beforeEach(async () => {
      const editor = await fetchBudgetEditor();
      fetches.length = 0;
      vi.mocked(fetchedBudgetEditor).mockReturnValue(null);
      vi.mocked(fetchBudgetEditor).mockImplementation(
        async () =>
          await new Promise((resolve, reject) => {
            fetches.push({
              arrive: async () => await act(async () => resolve(editor)),
              fail: async () => await act(async () => reject(new Error("offline"))),
            });
          }),
      );
      mockLoaderData = { ...baseLoaderData, budgetEntries: withBudget };
    });
    afterEach(() => {
      vi.useRealTimers();
      vi.mocked(fetchedBudgetEditor).mockReset();
      vi.mocked(fetchBudgetEditor).mockReset();
    });

    it("the budget stays on screen until it arrives, then opens with focus on its heading", async () => {
      vi.useFakeTimers();
      render(<BudgetContainer />);
      pressEdit();
      expect(screen.queryByTestId("finish-editing-btn")).toBeNull();
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(screen.getByText(WIZARD.opening)).toBeDefined();
      await fetches[1]?.arrive();
      expect(screen.getByTestId("budget-editor")).toBeDefined();
      expect(screen.queryByText(WIZARD.opening)).toBeNull();
      // At once, with no frame run: a frame can come before the late editor is drawn.
      expect(document.activeElement?.id).toBe("budget-editor-heading");
    });

    it("a failure is said on the page, and pressing again opens it", async () => {
      render(<BudgetContainer />);
      pressEdit();
      await fetches[1]?.fail();
      expect(screen.getByRole("alert").textContent).toContain(WIZARD.openFailed);
      pressEdit();
      expect(screen.queryByRole("alert")).toBeNull();
      await fetches[2]?.arrive();
      expect(screen.getByTestId("finish-editing-btn")).toBeDefined();
    });

    it("?add=1 opens it with the add row open when it arrives", async () => {
      mockSearchParams = new URLSearchParams("add=1");
      render(<BudgetContainer />);
      expect(screen.queryByTestId("budget-editor")).toBeNull();
      await fetches[1]?.arrive();
      const names = document.querySelectorAll('[id^="budget-editor-new-name-"]');
      expect(names).toHaveLength(1);
      expect(document.activeElement).toBe(names[0]);
    });

    it("Replace one of your entries instead opens it on the entry's offer when it arrives", async () => {
      mockLoaderData = {
        ...baseLoaderData,
        budgetEntries: [
          row({ id: "food", name: "Groceries", category: "food", amount: 300 }),
          row({ id: "old-rent", name: "Rent", category: "housing", amount: 0 }),
        ],
        userProfile: {
          ...baseLoaderData.userProfile,
          housingStatus: "renting",
          monthlyHousingCost: 900,
        },
      };
      render(<BudgetContainer />);
      fireEvent.click(screen.getByTestId("budget-link-notice-choose"));
      expect(screen.queryByTestId("budget-editor")).toBeNull();
      await fetches[1]?.arrive();
      expect(document.activeElement?.id).toBe("budget-editor-use-link-old-rent");
    });

    it("pressing Add common budget items drops the wait for it", async () => {
      render(<BudgetContainer />);
      pressEdit();
      pressAdd();
      await fetches[1]?.arrive();
      expect(screen.getByText(/Step 1 of/)).toBeDefined();
      expect(screen.queryByTestId("budget-editor")).toBeNull();
    });
  });

  describe("when the wizard's file has not arrived", () => {
    /** Each fetch waits for the test to settle it; the first is the page's own. */
    const fetches: Array<{ arrive: () => Promise<void>; fail: () => Promise<void> }> = [];

    beforeEach(async () => {
      const wizard = await fetchBudgetSetupWizard();
      fetches.length = 0;
      vi.mocked(fetchedBudgetSetupWizard).mockReturnValue(null);
      vi.mocked(fetchBudgetSetupWizard).mockImplementation(
        async () =>
          await new Promise((resolve, reject) => {
            fetches.push({
              arrive: async () => await act(async () => resolve(wizard)),
              fail: async () => await act(async () => reject(new Error("offline"))),
            });
          }),
      );
      mockLoaderData = { ...baseLoaderData, budgetEntries: withBudget };
    });
    afterEach(() => {
      vi.useRealTimers();
      vi.mocked(fetchedBudgetSetupWizard).mockReset();
      vi.mocked(fetchBudgetSetupWizard).mockReset();
    });

    it("the page asks for it unprompted, and says nothing if that fails", async () => {
      render(<BudgetContainer />);
      expect(fetches).toHaveLength(1);
      await fetches[0]?.fail();
      expect(screen.queryByRole("alert")).toBeNull();
    });

    it("the budget stays on screen until it arrives, and a slow one says it is opening", async () => {
      vi.useFakeTimers();
      render(<BudgetContainer />);
      pressAdd();
      expect(screen.queryByText(WIZARD.opening)).toBeNull();
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(screen.getByText(WIZARD.opening)).toBeDefined();
      expect(screen.getByRole("button", { name: "Edit budget" })).toBeDefined();
      await fetches[1]?.arrive();
      expect(screen.getByText(/Step 1 of/)).toBeDefined();
      expect(screen.queryByText(WIZARD.opening)).toBeNull();
      expect(screen.queryByRole("button", { name: "Edit budget" })).toBeNull();
    });

    it("a slow one says so in the Household view too, when the person switches meanwhile", async () => {
      mockLoaderData = {
        ...baseLoaderData,
        budgetEntries: withBudget,
        householdBudget: { withName: "Sam", budget: SIGNED_EXAMPLE },
      };
      render(<BudgetContainer />);
      await screen.findByRole("tab", { name: "Household" });
      vi.useFakeTimers();
      pressAdd();
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      fireEvent.mouseDown(screen.getByRole("tab", { name: "Household" }));
      expect(screen.queryByRole("button", { name: "Edit budget" })).toBeNull();
      expect(screen.getByText(WIZARD.opening)).toBeDefined();
    });

    it("a failure is said on the page, and pressing again opens it", async () => {
      render(<BudgetContainer />);
      pressAdd();
      await fetches[1]?.fail();
      expect(screen.getByRole("alert").textContent).toContain(WIZARD.openFailed);
      expect(screen.getByRole("button", { name: "Edit budget" })).toBeDefined();
      pressAdd();
      expect(screen.queryByRole("alert")).toBeNull();
      await fetches[2]?.arrive();
      expect(screen.getByText(/Step 1 of/)).toBeDefined();
    });

    it("Edit budget clears the failure", async () => {
      render(<BudgetContainer />);
      pressAdd();
      await fetches[1]?.fail();
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      expect(screen.queryByRole("alert")).toBeNull();
    });

    it("pressing something else drops the wait: it neither opens nor reports a failure", async () => {
      render(<BudgetContainer />);
      pressAdd();
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      fireEvent.click(screen.getByTestId("finish-editing-btn"));
      await fetches[1]?.arrive();
      expect(screen.getByRole("button", { name: "Edit budget" })).toBeDefined();
      expect(screen.queryByText(/Step 1 of/)).toBeNull();
    });

    it("?setup=common opens it when it arrives", async () => {
      mockSearchParams = new URLSearchParams("setup=common");
      render(<BudgetContainer />);
      expect(screen.queryByText(/Step 1 of/)).toBeNull();
      await fetches[1]?.arrive();
      expect(screen.getByText(/Step 1 of/)).toBeDefined();
    });
  });

  it("Add common budget items opens the wizard on the empty page and on a filled page alike", () => {
    // Empty page: the empty state's button opens the wizard in setup mode (step 1).
    const { unmount } = render(<BudgetContainer />);
    fireEvent.click(screen.getByTestId("add-suggested-defaults-btn"));
    expect(screen.queryByTestId("budget-editor")).toBeNull();
    expect(screen.getByText(/Step 1 of/)).toBeDefined();
    unmount();

    // Filled page: the header button of the same name opens the same wizard.
    mockLoaderData = { ...baseLoaderData, budgetEntries: withBudget };
    render(<BudgetContainer />);
    fireEvent.click(screen.getByTestId("add-common-items-btn"));
    expect(screen.queryByTestId("budget-editor")).toBeNull();
    expect(screen.getByText(/Step 1 of/)).toBeDefined();
  });

  it("Edit budget moves focus to the editor heading and scrolls it into view (P33)", async () => {
    mockLoaderData = { ...baseLoaderData, budgetEntries: withBudget };
    render(<BudgetContainer />);
    const focus = vi.spyOn(HTMLElement.prototype, "focus");
    fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
    await waitFor(() => expect(document.activeElement?.id).toBe("budget-editor-heading"));
    expect(focus).toHaveBeenCalledWith({ preventScroll: false });
    focus.mockRestore();
  });

  describe("the person's own Breathing room target", () => {
    it("measures it against breathing room's own figures and saves the months typed", async () => {
      loadTarget(8);
      renderWithAreas(["budget", "breathingRoomTarget"]);
      await waitFor(() => expect(roomSummary()).toMatch(/ Your target: 8 months\.$/));
      fireEvent.click(screen.getByRole("button", { name: "How long your money lasts" }));
      const target = await screen.findByRole("region", { name: "Your target" });
      // 8 x £1,200 = £9,600. £9,600 - £7,600 = £2,000.
      expect(target.textContent).toContain("£7,600 of £9,600");
      expect(target.textContent).toContain(
        "That is £2,000 more than the money you have to draw on now.",
      );
      fireEvent.click(within(target).getByRole("button", { name: "Change target" }));
      fireEvent.change(within(target).getByLabelText("Months of essentials"), {
        target: { value: "5" },
      });
      fireEvent.click(within(target).getByRole("button", { name: "Save target" }));
      await within(target).findByText("Target saved.");
      expect(mockUpdateProfile).toHaveBeenCalledWith({ breathingRoomTargetMonths: 5 });
    });

    it("shows nothing of it while the area is off or the flags are not read, saved or not", async () => {
      // The target's own file is already here, so it would draw at once if it were let through.
      await import("~/features/budget/components/BreathingRoomTargetPart/BreathingRoomTargetPart");
      for (const features of [["budget"] as const, null]) {
        loadTarget(8);
        const { unmount } = renderWithAreas(features);
        await act(async () => {});
        expect(roomSummary()).not.toContain("target");
        fireEvent.click(screen.getByRole("button", { name: "How long your money lasts" }));
        await act(async () => {});
        expect(screen.queryByRole("region", { name: "Your target" })).toBeNull();
        unmount();
        localStorage.clear();
      }
    });
  });

  it("keeps breathing room inputs for the visit only: not saved, not requested, not in the hero", async () => {
    mockLoaderData = { ...baseLoaderData, budgetEntries: withBudget };
    localStorage.clear();
    const { unmount } = render(<BudgetContainer />);
    fireEvent.click(screen.getByRole("button", { name: "How long your money lasts" }));
    const savedHero = saved();
    const savedStrip = strip();
    const requestsBefore = vi.mocked(global.fetch).mock.calls.length;

    fireEvent.click(
      screen.getByRole("button", { name: "Show estimate: redundancy pay, a spending cut" }),
    );
    fireEvent.change(screen.getByLabelText("Redundancy pay or lump sum"), {
      target: { value: "9000" },
    });
    expect(saved()).toBe(savedHero);
    expect(strip()).toBe(savedStrip);
    expect(localStorage.getItem("flump_runway_calculator_settings")).toBeNull();
    expect(vi.mocked(global.fetch).mock.calls.length).toBe(requestsBefore);
    expect(mockMarkChecklistStep).toHaveBeenCalledWith("runway", true);

    // ...and is gone after a reload (a fresh mount).
    unmount();
    render(<BudgetContainer />);
    fireEvent.click(
      screen.getByRole("button", { name: "Show estimate: redundancy pay, a spending cut" }),
    );
    expect((screen.getByLabelText("Redundancy pay or lump sum") as HTMLInputElement).value).toBe(
      "",
    );
  });

  it("counts a joint account at the user's share once in the runway (JO-2)", () => {
    // Easy access £7,600 held jointly at 40%: 7,600 x 0.40 = £3,040.
    // Sharing twice would give 3,040 x 0.40 = £1,216.
    mockLoaderData = {
      ...baseLoaderData,
      accounts: [
        {
          id: "acc-joint",
          name: "Easy access savings",
          type: "Saving",
          balance: 7600,
          ownership: "joint",
          sharePercent: 40,
        },
      ],
      accountDetails: [],
      budgetEntries: withBudget,
    };
    render(<BudgetContainer />);
    fireEvent.click(screen.getByRole("button", { name: "How long your money lasts" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Show estimate: redundancy pay, a spending cut" }),
    );
    const result = screen.getByTestId("runway-result");
    expect(within(result).getAllByRole("definition")[0]?.textContent).toBe("£3,040");
    expect(result.textContent).not.toContain("£1,216");
  });

  it("keeps the row and shows an error when deleting an entry fails", async () => {
    mockLoaderData = { ...baseLoaderData, budgetEntries: [row({})] };
    global.fetch = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 500 }));

    render(<BudgetContainer />);
    fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete Mortgage" }));
    fireEvent.click(await screen.findByRole("button", { name: "Delete entry" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/could not delete that entry\. Nothing has changed/i);
    expect(global.fetch).toHaveBeenCalledWith(
      "/api/budget-entries/b-1",
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(screen.getByTestId("budget-editor-amount-b-1")).toBeDefined();
  });

  it("updates an entry after a 412 by saying it changed somewhere else and reloading the rows", async () => {
    const read = withBudget.map((r) =>
      r.id === "b-1" ? { ...r, updatedAt: "2026-06-01T08:00:00.000Z" } : r,
    );
    mockLoaderData = { ...baseLoaderData, budgetEntries: read };
    const serverRows = withBudget.map((r) =>
      r.id === "b-1" ? { ...r, name: "Joint mortgage", amount: 1300, updatedAt: "2026-06-02" } : r,
    );
    vi.mocked(apiFetch).mockRejectedValueOnce(
      new BackendError(kindFromStatus(412), "/budget-entries/b-1", 412),
    );
    vi.mocked(apiFetchAll).mockResolvedValueOnce(serverRows);

    render(<BudgetContainer />);
    fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
    const amount = screen.getByTestId("budget-editor-amount-b-1");
    fireEvent.focus(amount);
    fireEvent.change(amount, { target: { value: "1250" } });
    fireEvent.blur(amount);

    const alert = await screen.findByText(
      "We did not save this because it was changed somewhere else. The latest version is now loaded. Check it and save again.",
    );
    expect(alert.closest('[role="alert"]')).not.toBeNull();
    // The save sent the version the page had read.
    expect(apiFetch).toHaveBeenCalledWith(
      "/budget-entries/b-1",
      expect.objectContaining({
        method: "PATCH",
        ifMatch: '"2026-06-01T08:00:00.000Z"',
      }),
    );
    expect(apiFetchAll).toHaveBeenCalledWith("/budget-entries", expect.anything());
    // The editor now holds the server's rows, so the next try sends the current version.
    await waitFor(() =>
      expect((screen.getByTestId("budget-editor-name-b-1") as HTMLInputElement).value).toBe(
        "Joint mortgage",
      ),
    );
    fireEvent.click(screen.getAllByRole("button", { name: "Finish editing" })[0] as HTMLElement);
    expect(within(screen.getByTestId("budget-category-housing")).getByText("£1,300")).toBeDefined();
  });

  it("renters: housing shows once, as the row, and rent is edited from the open row (E32)", async () => {
    mockLoaderData = withHousing("renting", 1200);
    render(<BudgetContainer />);
    expect(screen.getAllByTestId("budget-category-housing")).toHaveLength(1);
    const housingRow = screen.getByTestId("budget-category-housing");
    expect(within(housingRow).getByText("Renting")).toBeDefined();
    expect(screen.queryByRole("heading", { name: "Your details" })).toBeNull();
    expect(screen.queryByTestId("housing-details")).toBeNull();

    fireEvent.click(housingRow);
    expect(screen.getAllByTestId("housing-details")).toHaveLength(1);
    expect(screen.queryByLabelText("Rent each month")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Edit your rent" }));
    fireEvent.change(await screen.findByLabelText("Rent each month"), {
      target: { value: "950" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(mockUpdateProfile).toHaveBeenCalledWith({
        housingStatus: "renting",
        monthlyHousingCost: 950,
      }),
    );
    await waitFor(() => expect(screen.queryByLabelText("Rent each month")).toBeNull());
  });

  it("not said yet: the open housing row asks for rent and saves the person as renting", async () => {
    mockLoaderData = withHousing(null);
    render(<BudgetContainer />);
    const housingRow = screen.getByTestId("budget-category-housing");
    // No tenure to name, so the row shows its name and amount only.
    expect(within(housingRow).queryByText(/entr(y|ies)/)).toBeNull();
    fireEvent.click(housingRow);
    fireEvent.click(screen.getByRole("button", { name: "Add your rent" }));
    fireEvent.change(await screen.findByLabelText("Rent each month"), {
      target: { value: "900" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(mockUpdateProfile).toHaveBeenCalledWith({
        housingStatus: "renting",
        monthlyHousingCost: 900,
      }),
    );
  });

  it("owners with a mortgage: the housing row is a link to the mortgage page", () => {
    mockLoaderData = withHousing("mortgage", 1200);
    render(<BudgetContainer />);
    expect(screen.getAllByTestId("budget-category-housing")).toHaveLength(1);
    const housingRow = screen.getByTestId("budget-category-housing");
    expect(within(housingRow).getByText("Mortgage")).toBeDefined();
    expect(screen.queryByRole("heading", { name: "Your details" })).toBeNull();
    expect(housingRow.tagName).toBe("A");
    expect(housingRow.getAttribute("href")).toBe("/app/mortgage");
    expect(housingRow.textContent).toMatch(
      /^Housing\s*Mortgage\s*\d+% of going out,\s*£[\d,]+ a month, open the mortgage page$/,
    );
    // No panel opens: no housing details and no rent form.
    expect(screen.queryByTestId("housing-details")).toBeNull();
    expect(screen.queryByRole("button", { name: /Edit your rent|Add your rent/ })).toBeNull();
  });

  it("living with family: the row names it, £0 can be saved, and the tenure is kept", async () => {
    mockLoaderData = withHousing("living_with_family", 200);
    render(<BudgetContainer />);
    expect(screen.getAllByTestId("budget-category-housing")).toHaveLength(1);
    const housingRow = screen.getByTestId("budget-category-housing");
    expect(within(housingRow).getByText("Living with family or friends")).toBeDefined();
    fireEvent.click(housingRow);
    fireEvent.click(screen.getByRole("button", { name: "Edit what you pay" }));
    fireEvent.change(await screen.findByLabelText("What you pay each month"), {
      target: { value: "0" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(mockUpdateProfile).toHaveBeenCalledWith({
        housingStatus: "living_with_family",
        monthlyHousingCost: 0,
      }),
    );
  });

  describe("an entry that matches an account's monthly payment (audit slice 5)", () => {
    it("shows one note under the category row offering the link, and a row button in the editor", () => {
      mockLoaderData = withDuplicate();
      render(<BudgetContainer />);
      const note = screen.getByRole("note", { name: "About Car loan payment" });
      expect(note.textContent).toContain(
        "This matches the monthly payment of £265 a month on Car loan. Link it and it changes when the account does.",
      );
      expect(screen.getAllByRole("note", { name: /^About/ })).toHaveLength(1);
      expect(screen.getByTestId("budget-category-bills").getAttribute("aria-expanded")).toBe(
        "false",
      );
      // The editor offers the same link on the entry itself, not as a note.
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      expect(screen.queryByRole("note", { name: /^About/ })).toBeNull();
      expect(
        screen.getByRole("button", { name: "Link Car loan payment to Car loan" }),
      ).toBeDefined();
    });

    it("Link moves the entry to Debt, stores no amount, links the account and says Saved", async () => {
      mockLoaderData = withDuplicate();
      vi.mocked(apiFetch).mockResolvedValueOnce(
        row({
          id: "b-4",
          name: "Car loan payment",
          category: "debt",
          amount: 0,
          linkKind: "debt",
          linkAccountId: "acc-3",
        }),
      );
      render(
        <ToastProvider>
          <BudgetContainer />
        </ToastProvider>,
      );
      fireEvent.click(screen.getByRole("button", { name: "Link to Car loan" }));
      await waitFor(() =>
        expect(apiFetch).toHaveBeenCalledWith(
          "/budget-entries/b-4",
          expect.objectContaining({
            method: "PATCH",
            body: { amount: 0, category: "debt", linkKind: "debt", linkAccountId: "acc-3" },
          }),
        ),
      );
      expect(await screen.findByText("Saved")).toBeDefined();
      expect(screen.queryByRole("note", { name: /^About/ })).toBeNull();
      await waitFor(() =>
        expect(document.activeElement).toBe(screen.getByTestId("budget-category-debt")),
      );
      // The linked line reads the account's £265 and says where it comes from.
      fireEvent.click(screen.getByTestId("budget-category-debt"));
      expect(await screen.findByText("From Car loan")).toBeDefined();
    });

    it("a failed link keeps the note and shows the page error", async () => {
      mockLoaderData = withDuplicate();
      vi.mocked(apiFetch).mockRejectedValueOnce(new Error("offline"));
      render(<BudgetContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Link to Car loan" }));
      expect(
        await screen.findByText("We could not save your changes. Nothing has changed. Try again."),
      ).toBeDefined();
      expect(screen.getByRole("note", { name: /^About/ })).toBeDefined();
    });

    it("Keep my own figure hides the note for this visit only and stores nothing", async () => {
      mockLoaderData = withDuplicate();
      window.sessionStorage.clear();
      const { unmount } = render(<BudgetContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Keep my own figure" }));
      expect(screen.queryByRole("note", { name: /^About/ })).toBeNull();
      await waitFor(() =>
        expect(document.activeElement?.getAttribute("data-testid")).toMatch(/^budget-category-/),
      );
      expect(apiFetch).not.toHaveBeenCalled();
      expect(window.sessionStorage.length).toBe(0);
      unmount();
      render(<BudgetContainer />);
      expect(screen.getByRole("note", { name: "About Car loan payment" })).toBeDefined();
    });

    it("no matching debt: no note", () => {
      mockLoaderData = { ...withDuplicate(), accounts: baseLoaderData.accounts };
      render(<BudgetContainer />);
      expect(screen.queryByRole("note", { name: /About/ })).toBeNull();
      expect(screen.queryByRole("note", { name: /^About/ })).toBeNull();
    });
  });

  describe("owner items 7, 29, 30, 31, 32b and 33b", () => {
    const salaryProfile = {
      ...baseLoaderData.userProfile,
      annualSalary: 30_000,
      employmentType: "employed",
      pensionPercent: 5,
      isSalarySacrifice: false,
      taxRegion: "ENGLAND",
      studentLoanPlans: [],
    };
    const spendingOnly = [
      row({ id: "g", name: "Groceries", category: "expenses", amount: 300, isEssential: true }),
    ];

    it("is not empty when every row is a linked line (stored £0, read from saved facts)", () => {
      // Salary and rent saved, and the budget is only the two linked rows, each storing £0. The
      // resolved budget has take-home and rent in it, so the page shows it, never "No budget yet".
      mockLoaderData = {
        ...baseLoaderData,
        budgetEntries: [
          row({
            id: "lt",
            name: "Take-home pay",
            category: "income",
            isIncome: true,
            amount: 0,
            linkKind: "take_home",
          }),
          row({ id: "lh", name: "Rent", category: "housing", amount: 0, linkKind: "housing" }),
        ],
        userProfile: { ...salaryProfile, housingStatus: "renting", monthlyHousingCost: 900 },
      };
      render(<BudgetContainer />);
      expect(screen.getByTestId("budget-category-housing").textContent).toContain("£900");
      expect(screen.getByRole("region", { name: "How long your money lasts" })).toBeDefined();
      expect(screen.queryByText("No budget yet")).toBeNull();
    });

    it("puts Edit budget on Where your money goes, and not in the page header", () => {
      mockLoaderData = { ...baseLoaderData, budgetEntries: withBudget };
      render(<BudgetContainer />);
      const header = screen.getByTestId("budget-categories-header");
      expect(within(header).getByRole("button", { name: "Edit budget" })).toBeDefined();
      expect(screen.getAllByRole("button", { name: "Edit budget" })).toHaveLength(1);
    });

    it("has Finish editing at the foot of the editor, which returns to the budget", () => {
      mockLoaderData = { ...baseLoaderData, budgetEntries: withBudget };
      render(<BudgetContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      // The same action at the head and at the foot of the editor (owner item 29).
      const finish = screen.getAllByRole("button", { name: "Finish editing" });
      expect(finish).toHaveLength(2);
      fireEvent.click(finish[1] as HTMLElement);
      expect(screen.queryByTestId("budget-editor")).toBeNull();
      expect(screen.getByTestId("budget-category-expenses")).toBeDefined();
    });

    it("reads take-home pay from the profile's salary, with no budget row copied", () => {
      mockLoaderData = {
        ...baseLoaderData,
        budgetEntries: spendingOnly,
        userProfile: salaryProfile,
      };
      render(<BudgetContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      const amount = screen.getByLabelText("Amount for Take-home pay") as HTMLInputElement;
      expect(Number(amount.value.replaceAll(",", ""))).toBeGreaterThan(0);
      expect(screen.getByTestId("budget-editor-source-linked-take-home").textContent).toContain(
        "From your salary in Profile",
      );
      // Nothing was written: the figure is read, not copied.
      expect(apiFetch).not.toHaveBeenCalled();
    });

    it("keeps a rent the person typed in Housing: the saved rent is only offered", () => {
      // Typed rent £700, saved rent £900: a typed figure never leaves the totals unasked.
      mockLoaderData = {
        ...baseLoaderData,
        budgetEntries: [
          ...spendingOnly,
          row({ id: "old-rent", name: "Rent", category: "housing", amount: 700 }),
        ],
        userProfile: {
          ...baseLoaderData.userProfile,
          housingStatus: "renting",
          monthlyHousingCost: 900,
        },
      };
      render(<BudgetContainer />);
      const housing = screen.getByTestId("budget-category-housing");
      expect(housing.textContent).toContain("£700");
      expect(housing.textContent).not.toContain("£900");
    });

    // Each POST answers with the row it was sent, so the page holds what was saved.
    // Only the next `count` requests, so later tests keep the pass-through.
    const echoCreates = (count = 2) => {
      for (const id of ["new-1", "new-2"].slice(0, count)) {
        vi.mocked(apiFetch).mockImplementationOnce(
          async (_url: string, init?: { body?: unknown }) =>
            row({ id, ...(init?.body as Record<string, unknown>) }),
        );
      }
    };

    it("keeps the take-home it added when a one-off becomes regular income", async () => {
      const bonus = row({
        id: "bonus",
        name: "Bonus",
        category: "income",
        isIncome: true,
        amount: 600,
        frequency: "annual",
        oneOff: true,
        startMonth: "2027-01",
        endMonth: "2027-01",
      });
      echoCreates(1);
      vi.mocked(apiFetch).mockResolvedValueOnce({
        ...bonus,
        frequency: "monthly",
        oneOff: false,
        startMonth: null,
        endMonth: null,
      });
      mockLoaderData = {
        ...baseLoaderData,
        budgetEntries: [...spendingOnly, bonus],
        userProfile: salaryProfile,
      };
      render(<BudgetContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      fireEvent.change(screen.getByTestId("budget-editor-frequency-bonus"), {
        target: { value: "monthly" },
      });
      await waitFor(() => expect(apiFetch).toHaveBeenCalledTimes(2));
      expect(posted()).toEqual([
        expect.objectContaining({ isIncome: true, amount: 0, linkKind: "take_home" }),
      ]);
      expect(vi.mocked(apiFetch).mock.calls[1]?.[0]).toBe("/budget-entries/bonus");
    });

    it("keeps the take-home it added when the person adds their own income entry", async () => {
      // Salary saved, Groceries £300 only: the engine adds the take-home line. Adding "Child
      // benefit £100" first saves that line linked to the take-home (£0 stored), then the entry,
      // so the budget is the linked take-home plus £100, and nothing is left to offer.
      echoCreates();
      mockLoaderData = {
        ...baseLoaderData,
        budgetEntries: spendingOnly,
        userProfile: salaryProfile,
      };
      render(<BudgetContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      addInEditor("income", "Child benefit", "100");
      await waitFor(() => expect(posted()).toHaveLength(2));
      expect(posted()[0]).toMatchObject({ isIncome: true, amount: 0, linkKind: "take_home" });
      expect(posted()[1]).toMatchObject({ name: "Child benefit", amount: 100, isIncome: true });
      expect(posted()[1]?.linkKind).toBeUndefined();
      expect(screen.getByTestId("budget-editor-name-linked-take-home")).toBeDefined();
      expect(screen.queryByTestId("budget-link-notice")).toBeNull();
    });

    it("counts a take-home typed over the added line once, as the person's own figure", async () => {
      // Salary saved, Groceries £300 only: the engine adds the take-home line, whose field says a
      // typed figure is used instead. Typing £2,500 saves one unlinked £2,500 income row and
      // nothing linked, so money in is 2,500, never 2,500 plus the salary's take-home.
      echoCreates(1);
      mockLoaderData = {
        ...baseLoaderData,
        budgetEntries: spendingOnly,
        userProfile: salaryProfile,
      };
      render(<BudgetContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      const field = screen.getByLabelText("Amount for Take-home pay");
      fireEvent.focus(field);
      fireEvent.change(field, { target: { value: "2500" } });
      fireEvent.blur(field);
      await waitFor(() => expect(posted()).toHaveLength(1));
      expect(posted()[0]).toMatchObject({ isIncome: true, amount: 2500 });
      expect(posted()[0]?.linkKind).toBeUndefined();
      const card = document.getElementById("budget-money-in");
      expect(card?.textContent).toContain("Money in");
      expect(card?.textContent).toContain("£2,500");
    });

    it("keeps the rent it added when the person adds their own housing entry", async () => {
      // Rent £900 saved and no housing entry: the engine adds the rent line. Adding "Home
      // insurance £30" first saves that line linked to the rent, so housing is £900 + £30.
      echoCreates();
      mockLoaderData = {
        ...baseLoaderData,
        budgetEntries: spendingOnly,
        userProfile: {
          ...baseLoaderData.userProfile,
          housingStatus: "renting",
          monthlyHousingCost: 900,
        },
      };
      render(<BudgetContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      addInEditor("housing", "Home insurance", "30");
      await waitFor(() => expect(posted()).toHaveLength(2));
      expect(posted()[0]).toMatchObject({ category: "housing", name: "Rent", linkKind: "housing" });
      expect(posted()[1]).toMatchObject({ name: "Home insurance", amount: 30 });
      expect(screen.getByTestId("budget-editor-name-linked-housing")).toBeDefined();
      expect(screen.queryByTestId("budget-link-notice")).toBeNull();
    });

    it("lists the saved rent in Housing through the rent row linked to it", () => {
      mockLoaderData = {
        ...baseLoaderData,
        budgetEntries: [
          ...spendingOnly,
          row({
            id: "old-rent",
            name: "Rent",
            category: "housing",
            amount: 0,
            linkKind: "housing",
          }),
        ],
        userProfile: {
          ...baseLoaderData.userProfile,
          housingStatus: "renting",
          monthlyHousingCost: 900,
        },
      };
      render(<BudgetContainer />);
      const housing = screen.getByTestId("budget-category-housing");
      expect(housing.textContent).toContain("£900");
      expect(screen.queryByTestId("budget-link-notice")).toBeNull();
    });

    it("says the saved rent is not in the budget beside an unlinked rent row, and adds it on request", async () => {
      vi.mocked(apiFetch).mockResolvedValueOnce(
        row({ id: "new-rent", name: "Rent", category: "housing", amount: 0, linkKind: "housing" }),
      );
      mockLoaderData = {
        ...baseLoaderData,
        budgetEntries: [
          ...spendingOnly,
          row({ id: "old-rent", name: "Rent", category: "housing", amount: 0 }),
        ],
        userProfile: {
          ...baseLoaderData.userProfile,
          housingStatus: "renting",
          monthlyHousingCost: 900,
        },
      };
      render(<BudgetContainer />);
      // The £0 row is not filled on its own: the saved £900 is counted nowhere until chosen.
      expect(screen.getByTestId("budget-link-notice").textContent).toContain(
        "Your rent of £900 from your housing details is not in this budget yet.",
      );
      fireEvent.click(screen.getByRole("button", { name: "Add your rent of £900" }));
      await waitFor(() =>
        expect(apiFetch).toHaveBeenCalledWith(
          "/budget-entries",
          expect.objectContaining({
            method: "POST",
            body: expect.objectContaining({
              category: "housing",
              name: "Rent",
              amount: 0,
              linkKind: "housing",
            }),
          }),
        ),
      );
      await waitFor(() => expect(screen.queryByTestId("budget-link-notice")).toBeNull());
    });

    it("shows no source line or what-it-counts drawer under Breathing room (owner, 20 Dec 2026)", () => {
      mockLoaderData = { ...baseLoaderData, budgetEntries: withBudget };
      render(<BudgetContainer />);
      fireEvent.click(screen.getByRole("button", { name: "How long your money lasts" }));
      expect(screen.queryByTestId("breathing-room-source")).toBeNull();
      expect(screen.queryByRole("button", { name: /What Breathing room counts/ })).toBeNull();
      // Monzo £4,500 over the £1,200 essential mortgage row = 3.75, shown as 4 months.
      expect(document.querySelector('[data-figure="monthsOfCover"]')?.textContent).toBe("4 months");
    });

    it("an Essential switch flipped in Edit budget saves and changes breathing room", async () => {
      vi.mocked(apiFetch).mockResolvedValueOnce(
        row({
          id: "b-3",
          name: "Eating out",
          category: "expenses",
          amount: 300,
          isEssential: true,
        }),
      );
      mockLoaderData = { ...baseLoaderData, budgetEntries: withBudget };
      render(<BudgetContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      fireEvent.click(screen.getByTestId("budget-editor-essential-b-3"));
      await waitFor(() =>
        expect(apiFetch).toHaveBeenCalledWith(
          "/budget-entries/b-3",
          expect.objectContaining({ method: "PATCH", body: { isEssential: true } }),
        ),
      );
      fireEvent.click(screen.getByTestId("finish-editing-btn"));
      // £4,500 over £1,500 (1,200 + 300) = 3.0 months.
      await waitFor(() =>
        expect(screen.getByTestId("breathing-room-summary").textContent).toBe(
          "Breathing room: about 3 months.",
        ),
      );
    });

    it("the edit button saves an income kept and an Essential flag from one dialog (B14)", async () => {
      vi.mocked(apiFetch).mockResolvedValueOnce(
        row({
          id: "b-3",
          name: "Eating out",
          category: "expenses",
          amount: 300,
          isEssential: true,
        }),
      );
      mockLoaderData = { ...baseLoaderData, budgetEntries: withBudget };
      render(<BudgetContainer />);
      // The pencil sits in the section's corner, so the section need not be opened first.
      fireEvent.click(screen.getByRole("button", { name: "Edit breathing room" }));
      const dialog = within(screen.getByRole("dialog", { name: "Edit breathing room" }));
      fireEvent.click(dialog.getByRole("checkbox", { name: /Salary/ }));
      await waitFor(() =>
        expect(mockUpdateProfile).toHaveBeenCalledWith({ breathingRoomKeptIncomeIds: ["b-2"] }),
      );
      fireEvent.click(dialog.getByRole("switch", { name: /Eating out/ }));
      await waitFor(() =>
        expect(apiFetch).toHaveBeenCalledWith(
          "/budget-entries/b-3",
          expect.objectContaining({ method: "PATCH", body: { isEssential: true } }),
        ),
      );
    });

    it("works the figure out from the saved choices", () => {
      // Monzo left out: nothing to draw on, so 0 months (the wording says "about" as it does today).
      mockLoaderData = {
        ...baseLoaderData,
        budgetEntries: withBudget,
        userProfile: { ...baseLoaderData.userProfile, breathingRoomExcludedAccountIds: ["acc-1"] },
      };
      const { unmount } = render(<BudgetContainer />);
      expect(screen.getByTestId("breathing-room-summary").textContent).toBe(
        "Breathing room: about 0 months.",
      );
      unmount();
      // Salary £4,000 kept covers the £1,200 essential mortgage: nothing is drawn, no end date.
      mockLoaderData = {
        ...baseLoaderData,
        budgetEntries: withBudget,
        userProfile: { ...baseLoaderData.userProfile, breathingRoomKeptIncomeIds: ["b-2"] },
      };
      render(<BudgetContainer />);
      expect(screen.getByTestId("breathing-room-summary").textContent).toBe(
        "Breathing room: more than 10 years.",
      );
    });
  });

  it("shows the stale-rates banner when the calendar is past the latest supported tax year", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2028-06-01T12:00:00Z"));
    try {
      render(<BudgetContainer />);
      expect(screen.getByText(/Using 2027\/28 rates/)).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows the provisional-rates banner during a provisional tax year", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-06-01T12:00:00Z"));
    try {
      render(<BudgetContainer />);
      expect(
        screen.getByText(/2027\/28 rates are provisional: announced but not yet confirmed\./)
          .textContent,
      ).toBe("2027/28 rates are provisional: announced but not yet confirmed. Figures may change.");
    } finally {
      vi.useRealTimers();
    }
  });
});

const toIncomeStep = async () => {
  // Welcome, then the start choice, then income; the new step finishes its own updates.
  fireEvent.click(screen.getByTestId("add-suggested-defaults-btn"));
  fireEvent.click(screen.getByRole("button", { name: /Next/ }));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: /next/i })));
};

const withSaved = (customBudgetCategories: Array<string>) => ({
  accounts: [],
  accountDetails: [],
  budgetEntries: withBudget,
  userProfile: { monthlyTakeHome: 3500, customBudgetCategories },
});

const pressAddCategory = () =>
  fireEvent.click(screen.getByTestId("budget-editor-add-category-btn"));

const addCategory = (name: string) => {
  fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
  fireEvent.click(screen.getByTestId("budget-editor-add-category-btn"));
  fireEvent.change(screen.getByTestId("new-category-name-input"), { target: { value: name } });
  fireEvent.click(screen.getByTestId("save-new-category-btn"));
};

const moneyIn = () => {
  let card: HTMLElement | null = screen.getByText("Money in");
  while (card && !card.textContent?.includes("£")) {
    card = card.parentElement;
  }
  return card?.textContent ?? "";
};

const outcome = () => document.getElementById("runway-outcome")?.textContent ?? "";

const saver = (name: string) => ({
  id: "acc-s",
  name,
  type: "Saving",
  balance: 2000,
  monthlyContribution: 150,
});

const restoreApiFetch = async () => {
  const actual =
    await vi.importActual<typeof import("~/services/api-client")>("~/services/api-client");
  vi.mocked(apiFetch).mockImplementation(actual.apiFetch);
};

const editorHeadings = () =>
  within(screen.getByTestId("budget-editor"))
    .getAllByRole("heading", { level: 3 })
    .map((h) => h.textContent);

const editAmount = (id: string, value: string) => {
  const amount = screen.getByTestId(`budget-editor-amount-${id}`);
  fireEvent.focus(amount);
  fireEvent.change(amount, { target: { value } });
  fireEvent.blur(amount);
};

const editorRow = (id: string) =>
  screen.getByTestId(`budget-editor-name-${id}`).closest("li")?.textContent;

describe("BudgetContainer behaviour around saved data", () => {
  beforeEach(() => {
    // Each test starts from the sections' defaults, not one an earlier test opened.
    localStorage.removeItem(SECTION_OPEN_STORAGE_KEY);
    vi.clearAllMocks();
    mockLoaderData = baseLoaderData;
    mockSearchParams = new URLSearchParams();
    vi.stubGlobal("ENV", { VITE_API_URL: "https://api.example.test" });
    global.fetch = vi.fn<typeof fetch>().mockResolvedValue(new Response("[]", { status: 200 }));
  });

  const salaryProfile = {
    ...baseLoaderData.userProfile,
    annualSalary: 30_000,
    employmentType: "employed",
    pensionPercent: 5,
    isSalarySacrifice: false,
    taxRegion: "ENGLAND",
    studentLoanPlans: [],
  };
  const groceries = row({
    id: "g",
    name: "Groceries",
    category: "expenses",
    amount: 300,
    isEssential: true,
  });
  /** Each POST answers with the row it was sent, so the page holds what was saved. */
  let createdCount = 0;
  const echoCreates = () =>
    vi.mocked(apiFetch).mockImplementation(async (url: string, init?: { body?: unknown }) => {
      createdCount += 1;
      return row({ id: `new-${url}-${createdCount}`, ...(init?.body as object) });
    });

  it("renders a budget from loader data that has only the entries", () => {
    mockLoaderData = { budgetEntries: withBudget };
    render(<BudgetContainer />);
    expect(screen.getByRole("region", { name: "How long your money lasts" })).toBeDefined();
    fireEvent.click(screen.getByTestId("budget-category-housing"));
    expect(screen.getByTestId("housing-details")).toBeDefined();
  });

  it("a profile with no custom categories gives the standard editor sections only", () => {
    mockLoaderData = {
      ...baseLoaderData,
      budgetEntries: withBudget,
      userProfile: { monthlyTakeHome: 3500, customBudgetCategories: [] },
    };
    const { unmount } = render(<BudgetContainer />);
    fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
    const withEmptyList = editorHeadings();
    unmount();
    mockLoaderData = {
      ...baseLoaderData,
      budgetEntries: withBudget,
      userProfile: { monthlyTakeHome: 3500 },
    };
    render(<BudgetContainer />);
    fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
    expect(editorHeadings()).toEqual(withEmptyList);
  });

  it("a category that only an entry names stays, removable, once its last entry is deleted", async () => {
    mockLoaderData = {
      ...baseLoaderData,
      budgetEntries: [...withBudget, row({ id: "p-1", name: "Vet", category: "pets", amount: 20 })],
    };
    // The first delete fails; the second answers 204 with no body.
    global.fetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
      .mockResolvedValue(new Response(null, { status: 204 }));
    render(
      <ToastProvider>
        <BudgetContainer />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete Vet" }));
    fireEvent.click(await screen.findByRole("button", { name: "Delete entry" }));
    expect(await screen.findByText(/could not delete that entry/)).toBeDefined();
    // A failed delete is not reported as done.
    expect(screen.queryByText("Entry deleted")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Delete Vet" }));
    fireEvent.click(await screen.findByRole("button", { name: "Delete entry" }));
    await waitFor(() => expect(screen.queryByTestId("budget-editor-amount-p-1")).toBeNull());
    expect(await screen.findByText("Entry deleted")).toBeDefined();
    // Only that entry goes.
    expect(screen.getByTestId("budget-editor-amount-b-1")).toBeDefined();
    expect(screen.queryByText(/could not delete that entry/)).toBeNull();
    expect(mockRevalidate).toHaveBeenCalled();
    expect(editorHeadings()).toContain("Pets");
    fireEvent.click(screen.getByRole("button", { name: "Remove pets" }));
    await waitFor(() =>
      expect(mockUpdateProfile).toHaveBeenCalledWith({
        customBudgetCategories: ["subscriptions"],
      }),
    );
    await waitFor(() => expect(editorHeadings()).not.toContain("Pets"));
  });

  it("follows reloaded loader data: new entries, new categories, and a first budget", () => {
    const { rerender } = render(<BudgetContainer />);
    expect(screen.getByText("No budget yet")).toBeDefined();
    mockLoaderData = { ...baseLoaderData, budgetEntries: withBudget };
    rerender(<BudgetContainer />);
    expect(screen.queryByText("No budget yet")).toBeNull();
    expect(screen.queryByTestId("budget-category-pets")).toBeNull();
    mockLoaderData = {
      ...baseLoaderData,
      budgetEntries: [...withBudget, row({ id: "p-1", name: "Vet", category: "pets", amount: 20 })],
      userProfile: {
        ...baseLoaderData.userProfile,
        customBudgetCategories: ["subscriptions", "gifts"],
      },
    };
    rerender(<BudgetContainer />);
    expect(screen.getByTestId("budget-category-pets")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
    expect(editorHeadings()).toContain("Gifts");
    expect(editorHeadings()).toContain("Pets");
  });

  it("the editor drops the take-home line once a reload brings an income row of the person's own", () => {
    mockLoaderData = { ...baseLoaderData, budgetEntries: [groceries], userProfile: salaryProfile };
    const { rerender } = render(<BudgetContainer />);
    fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
    expect(screen.getByTestId("budget-editor-name-linked-take-home")).toBeDefined();
    mockLoaderData = {
      ...baseLoaderData,
      budgetEntries: [
        groceries,
        row({
          id: "i",
          name: "Salary",
          category: "income",
          amount: 2000,
          isIncome: true,
          isEssential: false,
        }),
      ],
      userProfile: salaryProfile,
    };
    rerender(<BudgetContainer />);
    expect(screen.queryByTestId("budget-editor-name-linked-take-home")).toBeNull();
  });

  it("a linked saving names the account as it is after a reload", () => {
    const savingLine = row({
      id: "ls",
      name: "Saving",
      category: "savings",
      amount: 0,
      isEssential: false,
      linkKind: "savings",
      linkAccountId: "acc-s",
    });
    mockLoaderData = {
      ...baseLoaderData,
      accounts: [saver("Rainy day saver")],
      accountDetails: [],
      budgetEntries: [...withBudget, savingLine],
    };
    const { rerender } = render(<BudgetContainer />);
    fireEvent.click(screen.getByTestId("budget-category-savings"));
    expect(screen.getByRole("list", { name: "Savings entries" }).textContent).toContain(
      "From Rainy day saver",
    );
    mockLoaderData = { ...mockLoaderData, accounts: [saver("Holiday pot")] };
    rerender(<BudgetContainer />);
    expect(screen.getByRole("list", { name: "Savings entries" }).textContent).toContain(
      "From Holiday pot",
    );
  });

  it("a budget whose rows all store £0, none linked, is empty", () => {
    mockLoaderData = {
      ...baseLoaderData,
      budgetEntries: [
        row({ id: "z-1", amount: 0 }),
        row({ id: "z-2", name: "Food", category: "expenses", amount: 0 }),
      ],
    };
    render(<BudgetContainer />);
    expect(screen.getByText("No budget yet")).toBeDefined();
  });

  it("one linked row among £0 rows makes a budget", () => {
    mockLoaderData = {
      ...baseLoaderData,
      budgetEntries: [
        row({ id: "z-1", name: "Food", category: "expenses", amount: 0 }),
        row({ id: "lh", name: "Rent", category: "housing", amount: 0, linkKind: "housing" }),
      ],
      userProfile: {
        ...baseLoaderData.userProfile,
        housingStatus: "renting",
        monthlyHousingCost: 900,
      },
    };
    render(<BudgetContainer />);
    expect(screen.queryByText("No budget yet")).toBeNull();
  });

  it("marks the months-of-cover step once, however many what-if changes follow", () => {
    mockLoaderData = { ...baseLoaderData, budgetEntries: withBudget };
    render(<BudgetContainer />);
    fireEvent.click(screen.getByRole("button", { name: "How long your money lasts" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Show estimate: redundancy pay, a spending cut" }),
    );
    const before = outcome();
    const lump = screen.getByLabelText("Redundancy pay or lump sum") as HTMLInputElement;
    fireEvent.change(lump, { target: { value: "9000" } });
    fireEvent.change(lump, { target: { value: "8000" } });
    expect(mockMarkChecklistStep.mock.calls.filter(([step]) => step === "runway")).toEqual([
      ["runway", true],
    ]);
    expect(lump.value.replaceAll(",", "")).toBe("8000");
    // £8,000 more to draw on lasts longer, so the illustration changes.
    expect(outcome()).not.toBe(before);
    // The what-if is kept for the visit: it is still there after editing the budget.
    fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Finish editing" })[0] as HTMLElement);
    const toggle = screen.queryByRole("button", {
      name: "Show estimate: redundancy pay, a spending cut",
    });
    if (toggle) {
      fireEvent.click(toggle);
    }
    expect(
      (screen.getByLabelText("Redundancy pay or lump sum") as HTMLInputElement).value.replaceAll(
        ",",
        "",
      ),
    ).toBe("8000");
  });

  it("clears the old saved months-of-cover preference from the browser", () => {
    localStorage.setItem("flump_runway_calculator_settings", '{"accounts":[]}');
    render(<BudgetContainer />);
    expect(localStorage.getItem("flump_runway_calculator_settings")).toBeNull();
  });

  it("a saved rent shows at once and keeps the rest of the profile's figures", async () => {
    mockLoaderData = {
      ...baseLoaderData,
      budgetEntries: [groceries],
      userProfile: { ...salaryProfile, housingStatus: "renting", monthlyHousingCost: 1200 },
    };
    render(<BudgetContainer />);
    const before = moneyIn();
    fireEvent.click(screen.getByTestId("budget-category-housing"));
    fireEvent.click(screen.getByRole("button", { name: "Edit your rent" }));
    fireEvent.change(await screen.findByLabelText("Rent each month"), {
      target: { value: "950" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(screen.getByTestId("budget-category-housing").textContent).toContain("£950"),
    );
    // The take-home from the salary is still counted.
    expect(moneyIn()).toBe(before);
  });

  it("opening the housing row shows the saved rent", () => {
    mockLoaderData = {
      ...baseLoaderData,
      budgetEntries: withBudget,
      userProfile: {
        ...baseLoaderData.userProfile,
        housingStatus: "renting",
        monthlyHousingCost: 1250,
      },
    };
    render(<BudgetContainer />);
    fireEvent.click(screen.getByTestId("budget-category-housing"));
    fireEvent.click(screen.getByRole("button", { name: "Edit your rent" }));
    const field = screen.getByLabelText("Rent each month") as HTMLInputElement;
    expect(field.value.replaceAll(",", "")).toBe("1250");
  });

  it("an opened category lists its own entries, each with its figure, and no housing details", () => {
    mockLoaderData = {
      ...baseLoaderData,
      budgetEntries: [
        ...withBudget,
        row({ id: "b-4", name: "Cinema", category: "expenses", amount: 40, isEssential: false }),
      ],
    };
    render(<BudgetContainer />);
    fireEvent.click(screen.getByTestId("budget-category-expenses"));
    const list = screen.getByRole("list", { name: "Expenses entries" });
    expect(within(list).getByText("Eating out")).toBeDefined();
    expect(within(list).getByText("£300")).toBeDefined();
    expect(within(list).getByText("£40")).toBeDefined();
    expect(within(list).queryByText("Mortgage")).toBeNull();
    expect(within(list).queryByText("Salary")).toBeNull();
    expect(screen.queryByTestId("housing-details")).toBeNull();
  });

  // Owner, 20 Dec 2026 (B13): a lone "ISA / Investments" showed no value, as a category's only
  // entry showed its name alone. Every entry now shows its figure and its share of going out.
  it("an opened category with one entry shows its figure and share of going out", () => {
    mockLoaderData = { ...baseLoaderData, budgetEntries: withBudget };
    render(<BudgetContainer />);
    fireEvent.click(screen.getByTestId("budget-category-housing"));
    const list = screen.getByRole("list", { name: "Housing entries" });
    expect(within(list).getByText("Mortgage")).toBeDefined();
    expect(within(list).getByText("£1,200")).toBeDefined();
    // Going out is 1,200 mortgage + 300 eating out = 1,500; 1,200 / 1,500 = 80%.
    expect(screen.getByTestId("budget-entry-share-b-1").textContent).toBe("80% of going out, ");
    expect(within(list).queryByText("Eating out")).toBeNull();
  });

  it("a linked rent with no saved rent says Not set in the opened row", () => {
    mockLoaderData = {
      ...baseLoaderData,
      budgetEntries: [
        groceries,
        row({ id: "lh", name: "Rent", category: "housing", amount: 0, linkKind: "housing" }),
        row({ id: "x", name: "Water", category: "housing", amount: 30 }),
      ],
      userProfile: { ...baseLoaderData.userProfile, housingStatus: "renting" },
    };
    render(<BudgetContainer />);
    fireEvent.click(screen.getByTestId("budget-category-housing"));
    const list = screen.getByRole("list", { name: "Housing entries" });
    expect(within(list).getByText("Rent")).toBeDefined();
    expect(within(list).getByText("Not set")).toBeDefined();
  });

  it("only the housing row links to the mortgage page or names the tenure", () => {
    mockLoaderData = {
      ...baseLoaderData,
      budgetEntries: withBudget,
      userProfile: {
        ...baseLoaderData.userProfile,
        housingStatus: "mortgage",
        monthlyHousingCost: 1200,
      },
    };
    const { unmount } = render(<BudgetContainer />);
    expect(screen.getByTestId("budget-category-expenses").tagName).not.toBe("A");
    unmount();
    mockLoaderData = {
      ...baseLoaderData,
      budgetEntries: withBudget,
      userProfile: {
        ...baseLoaderData.userProfile,
        housingStatus: "renting",
        monthlyHousingCost: 1200,
      },
    };
    render(<BudgetContainer />);
    expect(
      within(screen.getByTestId("budget-category-housing")).getByText("Renting"),
    ).toBeDefined();
    expect(
      within(screen.getByTestId("budget-category-expenses")).queryByText("Renting"),
    ).toBeNull();
  });

  it("Breathing room shows on the saved budget only: not while editing, not when empty", () => {
    const { unmount } = render(<BudgetContainer />);
    expect(screen.queryByRole("region", { name: "How long your money lasts" })).toBeNull();
    unmount();
    mockLoaderData = { ...baseLoaderData, budgetEntries: withBudget };
    render(<BudgetContainer />);
    expect(screen.getByRole("region", { name: "How long your money lasts" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
    expect(screen.queryByRole("region", { name: "How long your money lasts" })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Show estimate: redundancy pay, a spending cut" }),
    ).toBeNull();
  });

  it("the header offers no second way into the wizard while it is open", () => {
    mockLoaderData = { ...baseLoaderData, budgetEntries: withBudget };
    render(<BudgetContainer />);
    fireEvent.click(screen.getByTestId("add-common-items-btn"));
    expect(screen.queryByTestId("add-common-items-btn")).toBeNull();
  });

  it("Replace one of your entries instead opens the editor", () => {
    mockLoaderData = {
      ...baseLoaderData,
      budgetEntries: [
        groceries,
        row({ id: "old-rent", name: "Rent", category: "housing", amount: 0 }),
      ],
      userProfile: {
        ...baseLoaderData.userProfile,
        housingStatus: "renting",
        monthlyHousingCost: 900,
      },
    };
    render(<BudgetContainer />);
    fireEvent.click(screen.getByTestId("budget-link-notice-choose"));
    expect(screen.getByTestId("budget-editor")).toBeDefined();
    expect(screen.getByTestId("budget-editor-use-link-old-rent").textContent).toBe(
      "Use your saved rent of £900",
    );
  });

  it("Edit budget alone offers no saved figure on any entry until the person chooses to replace one", () => {
    // Rows carry no income type and a name decides nothing, so the take-home offer could land on
    // self-employed or rental income: it shows only once the person asks to pick an entry.
    mockLoaderData = {
      ...baseLoaderData,
      budgetEntries: [
        groceries,
        row({
          id: "pay",
          name: "Salary after tax",
          category: "income",
          amount: 2000,
          isIncome: true,
        }),
        row({
          id: "flat",
          name: "Rent from the flat",
          category: "income",
          amount: 900,
          isIncome: true,
        }),
      ],
      userProfile: salaryProfile,
    };
    render(<BudgetContainer />);
    fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
    expect(screen.queryByTestId("budget-editor-use-link-pay")).toBeNull();
    expect(screen.queryByTestId("budget-editor-use-link-flat")).toBeNull();
    // The notice inside the editor still offers to choose.
    fireEvent.click(screen.getByTestId("budget-link-notice-choose"));
    expect(screen.getByTestId("budget-editor-use-link-pay").textContent).toMatch(
      /^Use your take-home pay of £[\d,]+$/,
    );
    expect(screen.getByTestId("budget-editor-use-link-flat").textContent).toMatch(
      /^Use your take-home pay of £[\d,]+$/,
    );
    expect(screen.queryByTestId("budget-link-notice-choose")).toBeNull();
    // Leaving the editor and coming back through Edit budget starts without the offers again.
    fireEvent.click(screen.getAllByRole("button", { name: "Finish editing" })[0]);
    fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
    expect(screen.queryByTestId("budget-editor-use-link-pay")).toBeNull();
    expect(screen.getByTestId("budget-link-notice-choose").textContent).toBe(
      "Replace one of your entries instead",
    );
  });

  it("?setup=common arriving on the open page opens the wizard", () => {
    mockLoaderData = { ...baseLoaderData, budgetEntries: withBudget };
    const { rerender } = render(<BudgetContainer />);
    expect(screen.queryByText(/Step 1 of/)).toBeNull();
    mockSearchParams = new URLSearchParams("setup=common");
    rerender(<BudgetContainer />);
    expect(screen.getByText(/Step 1 of/)).toBeDefined();
  });

  const addsOnlyTheEntry = async (
    budgetEntries: Array<unknown>,
    userProfile: unknown,
    slug: string,
    name: string,
  ) => {
    echoCreates();
    mockLoaderData = { ...baseLoaderData, budgetEntries, userProfile };
    render(<BudgetContainer />);
    fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
    addInEditor(slug, name, "25");
    await waitFor(() => expect(posted().length).toBeGreaterThan(0));
    // Let any second save land before counting.
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });
    expect(posted()).toHaveLength(1);
    expect(posted()[0]).toMatchObject({ name, amount: 25 });
  };

  describe("adding entries in the editor", () => {
    afterEach(restoreApiFetch);

    it("the take-home line saved before an income entry is named, filed and counted as essential", async () => {
      echoCreates();
      mockLoaderData = {
        ...baseLoaderData,
        budgetEntries: [groceries],
        userProfile: salaryProfile,
      };
      render(<BudgetContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      addInEditor("income", "Child benefit", "100");
      await waitFor(() => expect(posted()).toHaveLength(2));
      expect(posted()[0]).toMatchObject({
        category: "income",
        name: "Take-home pay",
        isIncome: true,
        isEssential: true,
        linkKind: "take_home",
      });
      expect(mockRevalidate).toHaveBeenCalled();
    });

    it("the household contribution line keeps its own name", async () => {
      echoCreates();
      mockLoaderData = {
        ...baseLoaderData,
        budgetEntries: [groceries],
        userProfile: {
          ...baseLoaderData.userProfile,
          housingStatus: "living_with_family",
          monthlyHousingCost: 200,
        },
      };
      render(<BudgetContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      addInEditor("housing", "Contents insurance", "10");
      await waitFor(() => expect(posted()).toHaveLength(2));
      expect(posted()[0]).toMatchObject({
        category: "housing",
        name: "Household contribution",
        linkKind: "housing",
      });
    });

    const income = row({
      id: "i",
      name: "Salary",
      category: "income",
      amount: 2000,
      isIncome: true,
      isEssential: false,
    });
    const rentRow = row({ id: "r", name: "Rent", category: "housing", amount: 900 });
    const renting = { ...salaryProfile, housingStatus: "renting", monthlyHousingCost: 900 };

    it("a housing entry beside an existing housing row adds no rent line", () =>
      addsOnlyTheEntry([groceries, rentRow], renting, "housing", "Insurance"));

    it("a spending entry outside Housing adds no rent line", () =>
      addsOnlyTheEntry(
        [groceries],
        { ...baseLoaderData.userProfile, housingStatus: "renting", monthlyHousingCost: 900 },
        "expenses",
        "Gym",
      ));

    it("an income entry beside an existing income row adds no take-home or rent line", () =>
      addsOnlyTheEntry([groceries, income], renting, "income", "Bonus"));

    it("an income entry with no salary saved adds no take-home line", () =>
      addsOnlyTheEntry([groceries], { monthlyTakeHome: null }, "income", "Bonus"));

    it("a failed add says so, and the next good add clears the message", async () => {
      vi.mocked(apiFetch).mockRejectedValueOnce(new Error("offline"));
      mockLoaderData = { ...baseLoaderData, budgetEntries: withBudget };
      render(<BudgetContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      addInEditor("expenses", "Gym", "25");
      expect((await screen.findByRole("alert")).textContent).toMatch(
        /could not add that entry\. Nothing has changed/,
      );
      echoCreates();
      // The add row stays open with what was typed, so the same add is tried again.
      fireEvent.click(screen.getByTestId("budget-editor-add-expenses"));
      await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    });
  });

  describe("saving changes to entries", () => {
    afterEach(restoreApiFetch);

    it("sends the version of the entry being changed", async () => {
      const read = withBudget.map((r, i) => ({
        ...r,
        updatedAt: `2026-06-0${i + 1}T08:00:00.000Z`,
      }));
      mockLoaderData = { ...baseLoaderData, budgetEntries: read };
      vi.mocked(apiFetch).mockResolvedValueOnce({ ...read[2], amount: 350 });
      render(<BudgetContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      editAmount("b-3", "350");
      await waitFor(() =>
        expect(apiFetch).toHaveBeenCalledWith(
          "/budget-entries/b-3",
          expect.objectContaining({ method: "PATCH", ifMatch: '"2026-06-03T08:00:00.000Z"' }),
        ),
      );
      await waitFor(() => expect(mockRevalidate).toHaveBeenCalled());
    });

    it("a failed save that is not a conflict says so without reloading, and the next save clears it", async () => {
      mockLoaderData = { ...baseLoaderData, budgetEntries: withBudget };
      vi.mocked(apiFetch).mockRejectedValueOnce(
        new BackendError(kindFromStatus(500), "/budget-entries/b-3", 500),
      );
      render(<BudgetContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      editAmount("b-3", "350");
      expect((await screen.findByRole("alert")).textContent).toMatch(
        /could not save your changes\. Nothing has changed/,
      );
      expect(apiFetchAll).not.toHaveBeenCalled();
      vi.mocked(apiFetch).mockResolvedValueOnce({ ...withBudget[2], amount: 360 });
      editAmount("b-3", "360");
      await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    });
  });

  describe("adding and removing a category", () => {
    afterEach(() => mockUpdateProfile.mockReset().mockResolvedValue({}));

    it("saves the name trimmed and in lower case, once, and lists it from the reloaded profile", async () => {
      mockLoaderData = withSaved(["subscriptions"]);
      // The save resolves after the reload has brought the new list.
      mockUpdateProfile
        .mockClear()
        .mockImplementation(async (update: { customBudgetCategories: Array<string> }) => {
          mockLoaderData = withSaved(update.customBudgetCategories);
        });
      vi.mocked(apiFetch).mockClear();
      render(<BudgetContainer />);
      addCategory("  Holidays ");
      await waitFor(() => expect(screen.queryByText("Add budget category")).toBeNull());
      expect(mockUpdateProfile).toHaveBeenCalledExactlyOnceWith({
        customBudgetCategories: ["subscriptions", "holidays"],
      });
      // No second save beside it: two moved the profile's version apart, and one was refused.
      expect(apiFetch).not.toHaveBeenCalled();
      expect(editorHeadings()).toContain("Holidays");
    });

    it("a failed save says so in the form, keeps the name and lists no category", async () => {
      mockLoaderData = withSaved(["subscriptions"]);
      mockUpdateProfile.mockRejectedValueOnce(new Error("Backend request failed"));
      render(<BudgetContainer />);
      addCategory("Holidays");
      expect(await screen.findByText(EDITOR.addCategoryFailed)).toBeDefined();
      expect(screen.getByTestId("new-category-name-input")).toHaveProperty("value", "Holidays");
      fireEvent.click(screen.getByTestId("cancel-new-category-btn"));
      await waitFor(() => expect(screen.queryByText("Add budget category")).toBeNull());
      expect(editorHeadings()).toContain("Subscriptions");
      expect(editorHeadings()).not.toContain("Holidays");
    });

    it("a failed removal keeps the category and says so; the next one removes it", async () => {
      mockLoaderData = withSaved(["subscriptions", "holidays"]);
      mockUpdateProfile.mockRejectedValueOnce(new Error("offline"));
      const { rerender } = render(<BudgetContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      fireEvent.click(screen.getByRole("button", { name: "Remove holidays" }));
      expect((await screen.findByRole("alert")).textContent).toContain(EDITOR.removeCategoryFailed);
      expect(editorHeadings()).toContain("Holidays");
      fireEvent.click(screen.getByRole("button", { name: "Remove holidays" }));
      await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
      expect(mockUpdateProfile).toHaveBeenLastCalledWith({
        customBudgetCategories: ["subscriptions"],
      });
      mockLoaderData = withSaved(["subscriptions"]);
      rerender(<BudgetContainer />);
      expect(editorHeadings()).not.toContain("Holidays");
    });

    it("two quick removals each start from the list the one before left", async () => {
      mockLoaderData = withSaved(["subscriptions", "holidays", "pets"]);
      let finishFirst: (() => void) | undefined;
      mockUpdateProfile.mockClear().mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            finishFirst = resolve;
          }),
      );
      render(<BudgetContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      fireEvent.click(screen.getByRole("button", { name: "Remove holidays" }));
      fireEvent.click(screen.getByRole("button", { name: "Remove pets" }));
      await waitFor(() => expect(mockUpdateProfile).toHaveBeenCalledTimes(1));
      await act(async () => finishFirst?.());
      await waitFor(() =>
        expect(mockUpdateProfile).toHaveBeenLastCalledWith({
          customBudgetCategories: ["subscriptions"],
        }),
      );
    });

    it("a removal refused because the profile changed elsewhere adds no second message", async () => {
      mockLoaderData = withSaved(["subscriptions"]);
      mockUpdateProfile.mockRejectedValueOnce(new BackendError("client", "/user-profile", 412));
      render(<BudgetContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      fireEvent.click(screen.getByRole("button", { name: "Remove subscriptions" }));
      await act(async () => {});
      expect(screen.queryByRole("alert")).toBeNull();
      expect(editorHeadings()).toContain("Subscriptions");
    });

    it("a category removed elsewhere goes when the profile reloads", () => {
      mockLoaderData = withSaved(["subscriptions", "holidays"]);
      const { rerender } = render(<BudgetContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      expect(editorHeadings()).toContain("Holidays");
      mockLoaderData = withSaved(["subscriptions"]);
      rerender(<BudgetContainer />);
      expect(editorHeadings()).not.toContain("Holidays");
    });
  });

  describe("the setup wizard", () => {
    it("finishing setup marks the budget step and returns to the page", async () => {
      render(<BudgetContainer />);
      fireEvent.click(screen.getByTestId("add-suggested-defaults-btn"));
      for (let i = 0; i < 12; i += 1) {
        const finish = screen.queryByRole("button", { name: /Finish setup/ });
        if (finish) {
          fireEvent.click(finish);
          break;
        }
        fireEvent.click(screen.getByRole("button", { name: /Next/ }));
        await waitFor(() =>
          expect(screen.getByRole("button", { name: /Next|Finish setup/ })).toBeDefined(),
        );
      }
      await waitFor(() => expect(mockMarkChecklistStep).toHaveBeenCalledWith("budget", true));
      await waitFor(() => expect(screen.queryByText(/Step \d of/)).toBeNull());
    });

    it("the income step shows the take-home from the salary, with nothing after its last sentence", async () => {
      mockLoaderData = { ...baseLoaderData, userProfile: salaryProfile };
      render(<BudgetContainer />);
      await toIncomeStep();
      const callout = screen.getByTestId("wizard-linked-take-home");
      expect(callout.textContent).toMatch(/Your take-home pay of £[\d,]+/);
      expect(callout.textContent?.trim()).toMatch(/\.$/);
    });

    it("the income step has no take-home figure without a salary", async () => {
      mockLoaderData = { ...baseLoaderData, userProfile: { customBudgetCategories: [] } };
      render(<BudgetContainer />);
      await toIncomeStep();
      expect(screen.queryByTestId("wizard-linked-take-home")).toBeNull();
    });

    it("the savings step offers a saved account's monthly saving", async () => {
      mockLoaderData = {
        ...baseLoaderData,
        accounts: [
          {
            id: "acc-s",
            name: "Rainy day saver",
            type: "Saving",
            balance: 2000,
            monthlyContribution: 150,
          },
        ],
        accountDetails: [],
      };
      render(<BudgetContainer />);
      await toIncomeStep();
      // Income, housing, bills and expenses come before savings.
      for (let i = 0; i < 4; i += 1) {
        await waitFor(() => expect(screen.getByRole("button", { name: /Next/ })).toBeDefined());
        fireEvent.click(screen.getByRole("button", { name: /Next/ }));
      }
      expect(await screen.findByText(/Rainy day saver/)).toBeDefined();
    });

    it("the first income entry of a new budget is saved alone, and can be removed", async () => {
      echoCreates();
      try {
        mockLoaderData = { ...baseLoaderData, userProfile: salaryProfile };
        render(<BudgetContainer />);
        await toIncomeStep();
        fireEvent.click(await screen.findByRole("button", { name: "Add income entry" }));
        fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Salary" } });
        const amount = screen.getByLabelText("Amount a month");
        fireEvent.focus(amount);
        fireEvent.change(amount, { target: { value: "2000" } });
        fireEvent.click(screen.getByRole("button", { name: "Add entry" }));
        await waitFor(() => expect(posted().length).toBeGreaterThan(0));
        await new Promise((resolve) => {
          setTimeout(resolve, 20);
        });
        // A budget with no rows yet gets no take-home line added beside it.
        expect(posted()).toHaveLength(1);
        expect(posted()[0]).toMatchObject({ name: "Salary", isIncome: true });

        fireEvent.click(await screen.findByRole("button", { name: "Remove Salary" }));
        fireEvent.click(await screen.findByRole("button", { name: "Delete entry" }));
        await waitFor(() =>
          expect(vi.mocked(apiFetch).mock.calls.some(([, init]) => init?.method === "DELETE")).toBe(
            true,
          ),
        );
      } finally {
        await restoreApiFetch();
      }
    });
  });

  describe("entries with dates", () => {
    afterEach(restoreApiFetch);
    const month = getUkMonth(new Date());
    const later = (count: number) => addBudgetMonths(month, count);
    const pay = row({ id: "pay", name: "Pay", category: "income", amount: 2000, isIncome: true });

    it("counts this month's entries, and lists the others apart with what changes next", () => {
      mockLoaderData = {
        ...baseLoaderData,
        accounts: [],
        budgetEntries: [
          pay,
          row({
            id: "g",
            name: "Groceries",
            category: "expenses",
            amount: 300,
            amountChanges: [{ month: later(2), amount: 350 }],
          }),
          row({
            id: "n",
            name: "Nursery",
            category: "expenses",
            amount: 800,
            startMonth: later(3),
          }),
          row({ id: "o", name: "Old gym", category: "expenses", amount: 40, endMonth: later(-1) }),
        ],
        userProfile: { customBudgetCategories: [] },
      };
      render(<BudgetContainer />);
      // 2,000 - 300 this month; 2,000 - 350 from the change; less 800 once nursery starts.
      expect(document.getElementById("budget-going-out")?.textContent).toContain("£300");
      expect(screen.getByRole("list", { name: budgetMonthLabel(later(2)) }).textContent).toContain(
        "Groceries£300 to £350 a monthLeft over that month£1,650",
      );
      expect(screen.getByRole("list", { name: budgetMonthLabel(later(3)) }).textContent).toContain(
        "NurseryStarts at £800 a monthLeft over that month£850",
      );
      expect(screen.getByTestId("budget-upcoming").textContent).toContain("Coming up");
      expect(screen.getByTestId("budget-ended").textContent).toContain("Ended");
      // The open category says what is ahead for an entry, and leaves out the ones not counted.
      fireEvent.click(screen.getByTestId("budget-category-expenses"));
      const list = screen.getByRole("list", { name: "Expenses entries" });
      expect(list.textContent).toContain(`£350 a month from ${budgetMonthLabel(later(2))}.`);
      expect(list.textContent).not.toContain("Nursery");
      // The editor lists every entry, with its own saved amount.
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      expect(screen.getByLabelText("Amount for Groceries")).toHaveProperty("value", "300");
      expect(editorRow("n")).toContain(`Starts ${budgetMonthLabel(later(3))}.`);
      expect(editorRow("o")).toContain(`Ended ${budgetMonthLabel(later(-1))}.`);
    });

    it("an only entry at £0 now and £500 next month shows the budget and the change ahead", () => {
      mockLoaderData = {
        ...baseLoaderData,
        accounts: [],
        budgetEntries: [
          row({
            id: "n",
            name: "Nursery",
            category: "expenses",
            amount: 0,
            amountChanges: [{ month: later(1), amount: 500 }],
          }),
        ],
        userProfile: { customBudgetCategories: [] },
      };
      render(<BudgetContainer />);
      expect(screen.queryByText("No budget yet")).toBeNull();
      expect(document.getElementById("budget-going-out")?.textContent).toContain("£0");
      expect(screen.getByRole("list", { name: budgetMonthLabel(later(1)) }).textContent).toContain(
        "Nursery£0 to £500 a month",
      );
    });

    it("saves an entry's dates, and a new entry with the dates it was given", async () => {
      echoCreates();
      mockLoaderData = { ...baseLoaderData, budgetEntries: [pay, groceries] };
      render(<BudgetContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      fireEvent.click(screen.getByRole("button", { name: "Add dates, Groceries" }));
      fireEvent.change(screen.getByLabelText("Ends, month"), { target: { value: "08" } });
      fireEvent.change(screen.getByLabelText("Ends, year"), { target: { value: "2040" } });
      fireEvent.click(screen.getByRole("button", { name: "Save dates" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      const patch = vi.mocked(apiFetch).mock.calls.find(([, init]) => init?.method === "PATCH");
      expect(patch?.[1]?.body).toEqual({
        startMonth: null,
        endMonth: "2040-08",
        amountChanges: [],
      });

      fireEvent.click(screen.getByRole("button", { name: "Add to expenses" }));
      fireEvent.change(screen.getByLabelText("New entry name in Expenses"), {
        target: { value: "Nursery" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Add dates, Nursery" }));
      fireEvent.change(screen.getByLabelText("Starts, month"), { target: { value: "09" } });
      fireEvent.change(screen.getByLabelText("Starts, year"), { target: { value: "2030" } });
      fireEvent.click(screen.getByRole("button", { name: "Save dates" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      // Saving the dates of a new entry adds nothing yet.
      expect(posted()).toHaveLength(0);
      fireEvent.click(screen.getByRole("button", { name: "Add to Expenses" }));
      await waitFor(() => expect(posted()).toHaveLength(1));
      expect(posted()[0]).toMatchObject({ name: "Nursery", startMonth: "2030-09", endMonth: null });
    });

    it("offers no dates while the area is off, and still says the saved ones", () => {
      mockLoaderData = {
        ...baseLoaderData,
        budgetEntries: [pay, { ...groceries, endMonth: later(4) }],
      };
      render(
        <RolloutFeaturesContext.Provider value={["budget"]}>
          <BudgetContainer />
        </RolloutFeaturesContext.Provider>,
      );
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      expect(screen.queryByRole("button", { name: /^(Add|Change) dates/ })).toBeNull();
      expect(screen.getByRole("button", { name: "Remove dates, Groceries" })).toBeDefined();
      expect(screen.getByText(`Ends ${budgetMonthLabel(later(4))}.`)).toBeDefined();
    });

    it("keeps the take-home line up to its last month when another income is added", async () => {
      // A new job from three months' time, so the saved take-home counts up to the month before.
      // Adding Child benefit now would end that at once: it is saved first, with its last month.
      echoCreates();
      mockLoaderData = {
        ...baseLoaderData,
        budgetEntries: [
          groceries,
          row({
            id: "new-job",
            name: "New job",
            category: "income",
            amount: 2600,
            isIncome: true,
            startMonth: later(3),
          }),
        ],
        userProfile: salaryProfile,
      };
      render(<BudgetContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      expect(editorRow("linked-take-home")).toContain(
        `Counts until ${budgetMonthLabel(later(2))}, then your own entry takes over.`,
      );
      addInEditor("income", "Child benefit", "100");
      await waitFor(() => expect(posted()).toHaveLength(2));
      expect(posted()[0]).toMatchObject({ linkKind: "take_home", endMonth: later(2) });
      expect(posted()[1]).toMatchObject({ name: "Child benefit" });
    });

    const newJob = row({
      id: "new-job",
      name: "New job",
      category: "income",
      amount: 2600,
      isIncome: true,
      startMonth: later(3),
    });

    it("lets a new income that starts later take over from the saved take-home, never beside it", async () => {
      echoCreates();
      mockLoaderData = {
        ...baseLoaderData,
        budgetEntries: [groceries],
        userProfile: salaryProfile,
      };
      render(<BudgetContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      fireEvent.click(screen.getByRole("button", { name: "Add income" }));
      fireEvent.change(screen.getByLabelText("New entry name in Money in"), {
        target: { value: "New job" },
      });
      fireEvent.change(screen.getByLabelText("New entry amount in Money in"), {
        target: { value: "2600" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Add dates, New job" }));
      const [year, startMonth] = later(3).split("-");
      fireEvent.change(screen.getByLabelText("Starts, month"), { target: { value: startMonth } });
      fireEvent.change(screen.getByLabelText("Starts, year"), { target: { value: year } });
      fireEvent.click(screen.getByRole("button", { name: "Save dates" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      fireEvent.click(screen.getByRole("button", { name: "Add to Money in" }));
      await waitFor(() => expect(editorRow("linked-take-home")).toContain("Counts until"));
      expect(posted().map((body) => body?.name)).toEqual(["New job"]);
      fireEvent.click(screen.getAllByRole("button", { name: "Finish editing" })[0]);
      // 2,600 less groceries of 300.
      expect(screen.getByRole("list", { name: budgetMonthLabel(later(3)) }).textContent).toContain(
        "Left over that month£2,300",
      );
    });

    it("ends a take-home typed over the line where the next income starts", async () => {
      echoCreates();
      mockLoaderData = {
        ...baseLoaderData,
        budgetEntries: [groceries, newJob],
        userProfile: salaryProfile,
      };
      render(<BudgetContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      const field = screen.getByLabelText("Amount for Take-home pay");
      fireEvent.focus(field);
      fireEvent.change(field, { target: { value: "2100" } });
      fireEvent.blur(field);
      await waitFor(() => expect(posted()).toHaveLength(1));
      expect(posted()[0]).toMatchObject({ amount: 2100, endMonth: later(2) });
    });

    it("edits the amount that counts this month, and says later ones at the person's share", async () => {
      echoCreates();
      mockLoaderData = {
        ...baseLoaderData,
        budgetEntries: [
          pay,
          row({
            id: "g",
            name: "Groceries",
            category: "expenses",
            amount: 800,
            ownership: "joint",
            sharePercent: 50,
            amountChanges: [
              { month: later(-1), amount: 900 },
              { month: later(2), amount: 950 },
            ],
          }),
        ],
      };
      render(<BudgetContainer />);
      fireEvent.click(screen.getByTestId("budget-category-expenses"));
      const list = screen.getByRole("list", { name: "Expenses entries" }).textContent;
      expect(list).toContain(`£475 a month from ${budgetMonthLabel(later(2))}.`);
      expect(list).toContain("£450");
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      const field = screen.getByLabelText("Amount for Groceries");
      expect(field).toHaveProperty("value", "900");
      fireEvent.focus(field);
      fireEvent.change(field, { target: { value: "920" } });
      fireEvent.blur(field);
      await waitFor(() =>
        expect(
          vi.mocked(apiFetch).mock.calls.find(([, init]) => init?.method === "PATCH")?.[1]?.body,
        ).toEqual({
          amountChanges: [
            { month: later(-1), amount: 920 },
            { month: later(2), amount: 950 },
          ],
        }),
      );
    });

    it("offers no entry to replace when every one of the kind has ended", () => {
      mockLoaderData = {
        ...baseLoaderData,
        budgetEntries: [groceries, { ...pay, endMonth: later(-1) }],
        userProfile: salaryProfile,
      };
      render(<BudgetContainer />);
      expect(screen.getByTestId("budget-link-notice-add-take_home")).toBeDefined();
      expect(screen.queryByTestId("budget-link-notice-choose")).toBeNull();
    });
  });

  describe("the shared budget (E34 C5)", () => {
    const household = { withName: "Sam", budget: SIGNED_EXAMPLE };
    const own = [
      {
        id: "b-1",
        name: "Groceries",
        category: "expenses",
        amount: 300,
        frequency: "monthly",
        isIncome: false,
      },
    ];

    it("shows no switch to someone in no household", () => {
      mockLoaderData = { ...baseLoaderData, budgetEntries: own, householdBudget: null };
      render(<BudgetContainer />);
      expect(screen.queryByRole("tab", { name: "Household" })).toBeNull();
    });

    it("opens on the person's own budget; Household shows the shared one only, and Me goes back", async () => {
      mockLoaderData = { ...baseLoaderData, budgetEntries: own, householdBudget: household };
      render(<BudgetContainer />);
      expect(document.getElementById("household-budget-view")).toBeNull();
      expect(screen.getByRole("button", { name: "Edit budget" })).toBeDefined();
      const tab = await screen.findByRole("tab", { name: "Household" });
      tab.focus();
      fireEvent.mouseDown(tab);
      expect(screen.getByText("Opening the household view")).toBeDefined();
      expect(await screen.findByTestId("household-budget-view")).toBeDefined();
      expect(document.activeElement).toBe(tab);
      expect(screen.getByText("£1,970")).toBeDefined();
      expect(screen.queryByRole("button", { name: "Edit budget" })).toBeNull();
      fireEvent.mouseDown(screen.getByRole("tab", { name: "Me" }));
      expect(document.getElementById("household-budget-view")).toBeNull();
      expect(screen.getByRole("button", { name: "Edit budget" })).toBeDefined();
    });

    it("hides the switch while the person edits their own budget", async () => {
      mockLoaderData = { ...baseLoaderData, budgetEntries: own, householdBudget: household };
      render(<BudgetContainer />);
      await screen.findByRole("tab", { name: "Household" });
      fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
      expect(screen.queryByRole("tab", { name: "Household" })).toBeNull();
    });
  });

  describe("yearly and one-off bills", () => {
    const insurance = row({
      id: "ins",
      name: "Car insurance",
      category: "bills",
      amount: 600,
      frequency: "annual",
    });

    it("lists a yearly bill with no month, and opens its months in the editor", async () => {
      mockLoaderData = { ...baseLoaderData, budgetEntries: [insurance] };
      showBudget(["budget", "yearlyBills"]);
      fireEvent.click(await screen.findByRole("button", { name: "Add months, Car insurance" }));
      await waitFor(() => expect(document.activeElement?.id).toBe("budget-editor-ins-months-btn"));
    });

    it("while the area is off, shows the card only for months already saved", async () => {
      mockLoaderData = { ...baseLoaderData, budgetEntries: [insurance] };
      const { unmount } = showBudget(["budget"]);
      expect(screen.queryByText("Yearly and one-off bills")).toBeNull();
      unmount();
      mockLoaderData = { ...baseLoaderData, budgetEntries: [{ ...insurance, dueMonths: [3] }] };
      showBudget(["budget"]);
      expect(await screen.findByText("Yearly and one-off bills")).toBeDefined();
    });
  });

  it("a quick second choice of date changes the rent line the first one saved", async () => {
    const energy = row({ id: "energy", name: "Energy", category: "bills", amount: 90 });
    mockLoaderData = { ...withHousing("renting", 900), budgetEntries: [energy] };
    vi.mocked(apiFetch).mockImplementation(async (_path: string, init?: { body?: unknown }) =>
      row({
        id: "saved-rent",
        name: "Rent",
        category: "housing",
        amount: 0,
        linkKind: "housing",
        updatedAt: "2026-06-02T08:00:00.000Z",
        ...Object(init?.body),
      }),
    );
    showBudget(["budget"]);
    fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
    fireEvent.click(screen.getByRole("button", { name: "Set payment dates" }));
    const day = await screen.findByRole("combobox", { name: "Payment date, Rent" });
    for (const value of ["1", "2", "3"]) {
      fireEvent.change(day, { target: { value } });
    }
    await waitFor(() => expect(apiFetch).toHaveBeenCalledTimes(2));
    expect(vi.mocked(apiFetch).mock.calls).toEqual([
      [
        "/budget-entries",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({ linkKind: "housing", paymentDay: 1 }),
        }),
      ],
      [
        "/budget-entries/saved-rent",
        expect.objectContaining({
          method: "PATCH",
          body: { paymentDay: 3 },
          ifMatch: '"2026-06-02T08:00:00.000Z"',
        }),
      ],
    ]);
  });

  it("still saves the last date chosen when editing is finished during a save", async () => {
    const energy = row({ id: "energy", name: "Energy", category: "bills", amount: 90 });
    mockLoaderData = { ...baseLoaderData, budgetEntries: [energy] };
    const updatedAt = "2026-06-02T08:00:00.000Z";
    const first = Promise.withResolvers<unknown>();
    vi.mocked(apiFetch)
      .mockImplementationOnce(() => first.promise)
      .mockResolvedValue({ ...energy, paymentDay: 2, updatedAt });
    showBudget(["budget"]);
    fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
    fireEvent.click(screen.getByRole("button", { name: "Set payment dates" }));
    const day = screen.getByRole("combobox", { name: "Payment date, Energy" });
    fireEvent.change(day, { target: { value: "1" } });
    fireEvent.change(day, { target: { value: "2" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Finish editing" })[0]);
    first.resolve({ ...energy, paymentDay: 1, updatedAt });
    await waitFor(() => expect(apiFetch).toHaveBeenCalledTimes(2));
    expect(apiFetch).toHaveBeenLastCalledWith(
      "/budget-entries/energy",
      expect.objectContaining({ body: { paymentDay: 2 }, ifMatch: `"${updatedAt}"` }),
    );
  });

  it("sends the reloaded version when the save before it was refused", async () => {
    const energy = row({ id: "energy", name: "Energy", category: "bills", amount: 90 });
    mockLoaderData = { ...baseLoaderData, budgetEntries: [energy] };
    const updatedAt = "2026-06-03T08:00:00.000Z";
    const first = Promise.withResolvers<unknown>();
    vi.mocked(apiFetch)
      .mockImplementationOnce(() => first.promise)
      .mockResolvedValue({ ...energy, paymentDay: 2, updatedAt });
    vi.mocked(apiFetchAll).mockResolvedValueOnce([{ ...energy, updatedAt }]);
    showBudget(["budget"]);
    fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
    fireEvent.click(screen.getByRole("button", { name: "Set payment dates" }));
    const day = screen.getByRole("combobox", { name: "Payment date, Energy" });
    fireEvent.change(day, { target: { value: "1" } });
    fireEvent.change(day, { target: { value: "2" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Finish editing" })[0]);
    first.reject(new BackendError(kindFromStatus(412), "/budget-entries/energy", 412));
    await waitFor(() => expect(apiFetch).toHaveBeenCalledTimes(2));
    expect(apiFetch).toHaveBeenLastCalledWith(
      "/budget-entries/energy",
      expect.objectContaining({ body: { paymentDay: 2 }, ifMatch: `"${updatedAt}"` }),
    );
  });

  it("changes the rent line just saved when editing is finished before the second date goes", async () => {
    const energy = row({ id: "energy", name: "Energy", category: "bills", amount: 90 });
    mockLoaderData = { ...withHousing("renting", 900), budgetEntries: [energy] };
    const rent = { ...energy, id: "saved-rent", name: "Rent", amount: 0, linkKind: "housing" };
    const first = Promise.withResolvers<unknown>();
    vi.mocked(apiFetch)
      .mockImplementationOnce(() => first.promise)
      .mockResolvedValue({ ...rent, paymentDay: 2 });
    showBudget(["budget"]);
    fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
    fireEvent.click(screen.getByRole("button", { name: "Set payment dates" }));
    const day = await screen.findByRole("combobox", { name: "Payment date, Rent" });
    fireEvent.change(day, { target: { value: "1" } });
    fireEvent.change(day, { target: { value: "2" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Finish editing" })[0]);
    first.resolve({ ...rent, paymentDay: 1 });
    await waitFor(() => expect(apiFetch).toHaveBeenCalledTimes(2));
    expect(apiFetch).toHaveBeenLastCalledWith(
      "/budget-entries/saved-rent",
      expect.objectContaining({ method: "PATCH", body: { paymentDay: 2 } }),
    );
  });

  it("lists what comes out when once a cost has a payment date, and not before", async () => {
    const broadband = row({ id: "net", name: "Broadband", category: "bills", amount: 30 });
    mockLoaderData = { ...baseLoaderData, budgetEntries: [broadband] };
    const { unmount } = showBudget(["budget"]);
    expect(screen.queryByText("What comes out when")).toBeNull();
    unmount();
    mockLoaderData = { ...baseLoaderData, budgetEntries: [{ ...broadband, paymentDay: 5 }] };
    showBudget(["budget"]);
    const list = await screen.findByRole("list", { name: "What comes out when" });
    expect(list.textContent).toContain("5th");
  });
});
