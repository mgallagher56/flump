import { DATED_LINES, EDITOR, WIZARD } from "@flump/copy/budget";
import { PLAN_USE } from "@flump/copy/planAChange";
import type { PlanChange } from "@flump/finance-engine/plans";
import {
  PageActionsProvider,
  SECTION_OPEN_STORAGE_KEY,
  ToastProvider,
  useRegisteredPageActions,
} from "@repo/ui";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  clearChildcareHandOver,
  openBudgetWithChildcare,
} from "~/features/budget/childcareHandOver";
import { fetchAddCategoryModal } from "~/features/budget/components/AddCategoryModal/addCategoryModalFile";
import { fetchBreathingRoomChoicesForm } from "~/features/budget/components/BreathingRoomChoicesForm/breathingRoomChoicesFormFile";
import { fetchBudgetEditor } from "~/features/budget/components/BudgetEditor/budgetEditorFile";
import { fetchBudgetSetupWizard } from "~/features/budget/components/BudgetSetupWizard/budgetSetupWizardFile";
import { fetchChildcareEntryDialog } from "~/features/budget/components/ChildcareEntryDialog/childcareEntryDialogFile";
import type { ChildcareEntryDialogComponent } from "~/features/budget/components/ChildcareEntryDialog/childcareEntryDialogFile";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { apiFetch } from "~/services/api-client";
import { BackendError, kindFromStatus } from "~/services/backend-error";
import type { BudgetEntry } from "~/types/budget";
import BudgetContainer from "./BudgetContainer";

/**
 * What the person sees, and what is sent, in the cases a mutation run showed
 * BudgetContainer.test.tsx does not check: failures, reloads, focus and second visits.
 */

const mockUpdateProfile = vi.fn();
const mockMarkChecklistStep = vi.fn();
const mockSetSearchParams = vi.fn<(next: (from: URLSearchParams) => object) => void>();
let mockSearchParams = new URLSearchParams();
let mockLoaderData: object = {};

vi.mock("react-router", () => ({
  Link: ({ children, to, ...rest }: { children: ReactNode; to: string }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
  useLoaderData: () => mockLoaderData,
  useNavigate: () => vi.fn(),
  useRevalidator: () => ({ revalidate: vi.fn(), state: "idle" }),
  useSearchParams: () => [mockSearchParams, mockSetSearchParams],
  useBlocker: () => ({ state: "unblocked" }),
}));

// A mock's factory runs once, so what it exports decides whether the file came.
const connection = vi.hoisted(() => ({ offline: true }));
vi.mock("~/features/household/components/HouseholdBudgetView/HouseholdBudgetView", () => ({
  get HouseholdBudgetView() {
    if (connection.offline) {
      throw new Error("offline");
    }
    return () => <p>The household budget</p>;
  },
}));

vi.mock("~/hooks/useUserProfile", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~/hooks/useUserProfile")>()),
  useUserProfile: () => ({
    profile: {},
    updateProfile: mockUpdateProfile,
    markChecklistStep: mockMarkChecklistStep,
  }),
}));

vi.mock("~/services/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("~/services/api-client")>();
  return { ...actual, apiFetch: vi.fn() };
});

vi.mock(
  "~/features/budget/components/ChildcareEntryDialog/childcareEntryDialogFile",
  async (importOriginal) => {
    const file =
      await importOriginal<
        typeof import("~/features/budget/components/ChildcareEntryDialog/childcareEntryDialogFile")
      >();
    return { fetchChildcareEntryDialog: vi.fn(file.fetchChildcareEntryDialog) };
  },
);

// These two files never arrive here: BudgetContainer.test.tsx covers them when they do.
vi.mock("~/features/budget/components/LivingCostsHelp/LivingCostsHelp", () => {
  throw new Error("offline");
});
vi.mock("~/features/budget/components/BreathingRoomTargetPart/BreathingRoomTargetPart", () => {
  throw new Error("offline");
});

const row = (overrides: Partial<BudgetEntry>): BudgetEntry => ({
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

const housing = row({});
const salary = row({
  id: "b-2",
  name: "Salary",
  category: "income",
  amount: 4000,
  isIncome: true,
  isEssential: false,
});
const vet = row({ id: "p-1", name: "Vet", category: "pets", amount: 20 });

const carLoan = {
  id: "acc-loan",
  name: "Car loan",
  type: "Loan",
  balance: -5000,
  interestRate: 7.9,
  monthlyContribution: 265,
};
const saver = {
  id: "acc-s",
  name: "Rainy day saver",
  type: "Saving",
  balance: 2000,
  monthlyContribution: 150,
};

const salaryProfile = {
  annualSalary: 30_000,
  employmentType: "employed",
  pensionPercent: 5,
  isSalarySacrifice: false,
  taxRegion: "ENGLAND",
  studentLoanPlans: [],
};

const load = (
  budgetEntries: Array<BudgetEntry>,
  userProfile: object = {},
  accounts: Array<unknown> = [],
) => {
  mockLoaderData = { accounts, accountDetails: [], budgetEntries, userProfile };
};

const pressEdit = () => fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
const pressFinish = () => fireEvent.click(screen.getByTestId("finish-editing-btn"));
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const category = (slug: string) => screen.getByTestId(`budget-category-${slug}`);
const isOpen = (slug: string) => category(slug).getAttribute("aria-expanded");
const openAddRows = () => document.querySelectorAll('[id^="budget-editor-new-name-"]').length;

const addCategory = (name: string) => {
  fireEvent.click(screen.getByTestId("budget-editor-add-category-btn"));
  fireEvent.change(screen.getByTestId("new-category-name-input"), { target: { value: name } });
  fireEvent.click(screen.getByTestId("save-new-category-btn"));
};

/** Follows a link to this page, which drops its parameter as the router does. */
const follow = (query: string, rerender: (ui: ReactNode) => void) => {
  mockSearchParams = new URLSearchParams(query);
  rerender(<BudgetContainer />);
  mockSearchParams = new URLSearchParams();
  rerender(<BudgetContainer />);
};

/** Holds back every animation frame asked for from now on, for the test to run. */
const holdFrames = () => {
  const frames: Array<FrameRequestCallback> = [];
  vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation((frame) => frames.push(frame));
  return () =>
    act(() => {
      for (const frame of frames.splice(0)) {
        frame(0);
      }
    });
};

/** The income step of first-time setup, in 2027/28, when some rates are not published. The two
 * tests that use it fail once those rates are added: move them to a later year then. */
const incomeStepIn2027 = async (profile: object) => {
  vi.setSystemTime(new Date("2027-06-15T12:00:00Z"));
  load([], { ...salaryProfile, ...profile });
  render(<BudgetContainer />);
  press("Add common budget items");
  press(/Next/);
  await act(async () => press("Start blank"));
};

const handOver = (monthly: number, rerender: (ui: ReactNode) => void) => {
  openBudgetWithChildcare(vi.fn(), monthly);
  follow("add=1", rerender);
};

const dialogAmount = () =>
  within(screen.getByRole("dialog")).getByLabelText<HTMLInputElement>(/Amount/).value;

const withToasts = (ui: ReactNode) => <ToastProvider>{ui}</ToastProvider>;

const loanPayment = (name: string) =>
  row({ id: "b-loan", name: "Car loan payment", category: name, amount: 265 });

/** The phone menu's list of this page's actions, as the app shell reads it. */
const PhoneMenu = () => <output>{useRegisteredPageActions().map((action) => action.label)}</output>;
const phoneMenu = () => screen.getByRole("status").textContent;

beforeAll(async () => {
  await Promise.all([
    fetchAddCategoryModal(),
    fetchBreathingRoomChoicesForm(),
    fetchBudgetEditor(),
    fetchBudgetSetupWizard(),
    fetchChildcareEntryDialog(),
  ]);
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-06-15T12:00:00Z"));
  localStorage.removeItem(SECTION_OPEN_STORAGE_KEY);
  mockSearchParams = new URLSearchParams();
  mockUpdateProfile.mockReset().mockResolvedValue({});
  mockMarkChecklistStep.mockReset().mockResolvedValue({});
  mockSetSearchParams.mockReset();
  vi.mocked(apiFetch).mockReset();
  vi.mocked(fetchChildcareEntryDialog).mockReset();
  clearChildcareHandOver();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("BudgetContainer: what the person gets", () => {
  it("goes without a part whose file cannot be fetched, and keeps the page", async () => {
    // £2,400 to draw on over the £1,200 mortgage: 2 months.
    load([housing, salary], {}, [{ ...saver, balance: 2400 }]);
    render(
      <RolloutFeaturesContext.Provider value={["budget", "helpSignposts", "breathingRoomTarget"]}>
        <BudgetContainer />
      </RolloutFeaturesContext.Provider>,
    );
    await act(async () => await vi.dynamicImportSettled());
    expect(screen.getByRole("heading", { level: 1, name: "Your budget" })).toBeDefined();
    expect(screen.getByTestId("breathing-room-summary").textContent).toContain("2 months");
    expect(screen.queryByRole("region", { name: "Help with living costs" })).toBeNull();
    expect(screen.getByRole("link", { name: /MoneyHelper/ })).toBeDefined();
  });

  it("with nothing loaded: an empty budget, and a wizard that holds no entry", async () => {
    mockLoaderData = {};
    render(<BudgetContainer />);
    expect(screen.getByText("No budget yet")).toBeDefined();
    press("Add common budget items");
    press(/Next/);
    await act(async () => press("Start blank"));
    expect(
      screen.getByText("No income yet. Add your salary or other earnings below."),
    ).toBeDefined();
  });

  it("with no profile loaded, the editor opens and offers no sharing", () => {
    mockLoaderData = { budgetEntries: [housing] };
    render(<BudgetContainer />);
    pressEdit();
    expect(screen.getByLabelText<HTMLInputElement>("Name of Mortgage").value).toBe("Mortgage");
    expect(screen.queryByText("Joint")).toBeNull();
  });

  describe("after a reload", () => {
    it("the wizard offers an account that has just arrived", async () => {
      load([housing, salary]);
      const { rerender } = render(<BudgetContainer />);
      load([housing, salary], {}, [saver]);
      rerender(<BudgetContainer />);
      press("Add common budget items");
      for (let i = 0; i < 6 && !screen.queryByTestId("wizard-account-lines-savings"); i += 1) {
        await act(async () => press(/Next/));
      }
      expect(screen.getByTestId("wizard-account-lines-savings").textContent).toContain(
        "Rainy day saver",
      );
    });

    it("an entry that has ended joins the ended ones, and leaves the page while editing", () => {
      load([housing, salary]);
      const { rerender } = render(<BudgetContainer />);
      expect(screen.queryByRole("button", { name: DATED_LINES.endedTitle })).toBeNull();
      load([
        housing,
        salary,
        row({ id: "gym", name: "Gym", category: "expenses", endMonth: "2026-05" }),
      ]);
      rerender(<BudgetContainer />);
      press(DATED_LINES.endedTitle);
      expect(
        within(screen.getByRole("list", { name: DATED_LINES.endedTitle })).getByText("Gym"),
      ).toBeDefined();
      pressEdit();
      expect(screen.queryByRole("button", { name: DATED_LINES.endedTitle })).toBeNull();
    });
  });

  it("offers Add common budget items to the phone menu only while the budget is shown", () => {
    const page = (
      <PageActionsProvider>
        <PhoneMenu />
        <BudgetContainer />
      </PageActionsProvider>
    );
    load([housing, salary]);
    const { unmount } = render(page);
    expect(phoneMenu()).toBe("Add common budget items");
    pressEdit();
    expect(phoneMenu()).toBe("");
    unmount();
    load([]);
    render(page);
    expect(phoneMenu()).toBe("");
  });

  describe("an opened category", () => {
    it("says where a linked figure comes from, then its dates", () => {
      load(
        [
          housing,
          row({
            id: "b-loan",
            name: "Car loan payment",
            category: "debt",
            amount: 0,
            linkKind: "debt",
            linkAccountId: "acc-loan",
            endMonth: "2027-03",
          }),
        ],
        {},
        [carLoan],
      );
      render(<BudgetContainer />);
      fireEvent.click(category("debt"));
      expect(screen.getByRole("list", { name: "Debt entries" }).textContent).toContain(
        "From Car loan. Ends March 2027.",
      );
    });

    it("with more than eight entries offers all of them by name", () => {
      load(
        Array.from({ length: 9 }, (_, i) =>
          row({ id: `e-${i}`, name: `Bill ${i + 1}`, category: "bills", amount: 10 }),
        ),
      );
      render(<BudgetContainer />);
      fireEvent.click(category("bills"));
      expect(screen.queryByText("Bill 9")).toBeNull();
      press("Show all 9 entries");
      expect(screen.getByText("Bill 9")).toBeDefined();
    });
  });

  describe("saved figures", () => {
    it("Add your take-home pay saves a line linked to take-home pay", async () => {
      load([housing, salary], salaryProfile);
      vi.mocked(apiFetch).mockResolvedValueOnce(
        row({
          id: "pay",
          name: "Take-home pay",
          category: "income",
          amount: 0,
          isIncome: true,
          linkKind: "take_home",
        }),
      );
      render(<BudgetContainer />);
      press(/^Add your take-home pay of £/);
      await waitFor(() => expect(screen.queryByTestId("budget-link-notice")).toBeNull());
      expect(apiFetch).toHaveBeenCalledTimes(1);
      expect(apiFetch).toHaveBeenCalledWith(
        "/budget-entries",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({ category: "income", linkKind: "take_home", amount: 0 }),
        }),
      );
    });

    it("the breathing room dialog changes the saved row behind a linked saving", async () => {
      load(
        [
          housing,
          row({
            id: "b-save",
            name: "Rainy day",
            category: "savings",
            amount: 0,
            isEssential: false,
            linkKind: "savings",
            linkAccountId: "acc-s",
          }),
        ],
        {},
        [saver],
      );
      vi.mocked(apiFetch).mockReturnValue(Promise.withResolvers().promise);
      render(<BudgetContainer />);
      press("How long your money lasts");
      press("Edit breathing room");
      fireEvent.click(screen.getByRole("switch", { name: /Rainy day/ }));
      await waitFor(() =>
        expect(apiFetch).toHaveBeenCalledWith(
          "/budget-entries/b-save",
          expect.objectContaining({ method: "PATCH", body: { isEssential: true } }),
        ),
      );
    });

    it("setup says what the take-home leaves out: a student loan with no published threshold", async () => {
      await incomeStepIn2027({ studentLoanPlans: ["plan1"] });
      const callout = screen.getByTestId("wizard-linked-take-home").textContent;
      expect(callout).toMatch(/^Your take-home pay of £[\d,]+/);
      expect(callout).toMatch(
        / The 2027\/28 repayment threshold for this student loan plan is not published yet, so repayments are not included\.$/,
      );
    });

    it("setup says why there is no take-home: no published Scottish rates", async () => {
      await incomeStepIn2027({ taxRegion: "SCOTLAND" });
      expect(screen.queryByTestId("wizard-linked-take-home")).toBeNull();
      expect(screen.getByTestId("wizard-take-home-notice").textContent).toBe(
        "Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year.",
      );
    });
  });

  describe("links that open the page", () => {
    it("?setup=common opens the wizard once a visit, even when followed again", () => {
      load([housing, salary]);
      mockSearchParams = new URLSearchParams("setup=common");
      const { rerender } = render(<BudgetContainer />);
      expect(screen.getByText(/Step 1 of/)).toBeDefined();
      press("Cancel");
      mockSearchParams = new URLSearchParams();
      rerender(<BudgetContainer />);
      mockSearchParams = new URLSearchParams("setup=common");
      rerender(<BudgetContainer />);
      expect(screen.queryByText(/Step 1 of/)).toBeNull();
      expect(mockSetSearchParams).toHaveBeenCalledTimes(1);
    });

    it("?add=1 offers no saved figure on an entry, and its add row does not come back later", () => {
      load([housing, salary], salaryProfile);
      const { rerender } = render(<BudgetContainer />);
      follow("add=1", rerender);
      expect(openAddRows()).toBe(1);
      expect(screen.queryByTestId("budget-editor-use-link-b-2")).toBeNull();
      pressFinish();
      pressEdit();
      expect(openAddRows()).toBe(0);
      pressFinish();
      follow("add=1", rerender);
      expect(openAddRows()).toBe(1);
      pressFinish();
      press("Replace one of your entries instead");
      expect(screen.getByTestId("budget-editor-use-link-b-2")).toBeDefined();
      expect(openAddRows()).toBe(0);
    });
  });

  describe("a cost handed over by the childcare calculator", () => {
    const saved = row({
      id: "c-1",
      name: "Childcare or nursery",
      category: "children",
      amount: 401,
    });

    it("once saved: says Saved, opens its category and moves focus there", async () => {
      load([housing, salary]);
      vi.mocked(apiFetch).mockResolvedValueOnce(saved);
      const { rerender } = render(withToasts(<BudgetContainer />));
      handOver(401, (ui) => rerender(withToasts(ui)));
      await screen.findByRole("dialog");
      expect(dialogAmount()).toBe("401");
      press("Save");
      expect(await screen.findByText(EDITOR.saved)).toBeDefined();
      expect(isOpen("children")).toBe("true");
      await waitFor(() => expect(document.activeElement).toBe(category("children")));
    });

    it("saved over the open editor, which has no category row to focus, joins the editor's entries", async () => {
      load([housing, salary]);
      vi.mocked(apiFetch).mockResolvedValueOnce(saved);
      const { rerender } = render(<BudgetContainer />);
      pressEdit();
      handOver(401, rerender);
      await screen.findByRole("dialog");
      const runFrames = holdFrames();
      press("Save");
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(runFrames).not.toThrow();
      expect(screen.getByLabelText<HTMLInputElement>("Name of Childcare or nursery").value).toBe(
        "Childcare or nursery",
      );
    });

    it("Cancel closes it and saves nothing", async () => {
      load([housing, salary]);
      const { rerender } = render(<BudgetContainer />);
      handOver(401, rerender);
      const dialog = within(await screen.findByRole("dialog"));
      fireEvent.click(dialog.getByRole("button", { name: "Cancel" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(apiFetch).not.toHaveBeenCalled();
    });

    it("the same cost handed over again after a failed fetch opens the form, which saves", async () => {
      load([housing, salary]);
      vi.mocked(apiFetch).mockResolvedValueOnce(saved);
      vi.mocked(fetchChildcareEntryDialog).mockRejectedValueOnce(new Error("offline"));
      const { rerender } = render(<BudgetContainer />);
      handOver(401, rerender);
      expect((await screen.findByRole("alert")).textContent).toContain(WIZARD.openFailed);
      handOver(401, rerender);
      await screen.findByRole("dialog");
      expect(dialogAmount()).toBe("401");
      press("Save");
      // Nowhere to say Saved here, and focus still moves.
      await waitFor(() => expect(document.activeElement?.id).toBe("budget-category-children"));
    });

    it("a fetch that fails for an earlier cost says nothing and keeps the later one", async () => {
      const form = await fetchChildcareEntryDialog();
      const fetches: Array<PromiseWithResolvers<ChildcareEntryDialogComponent>> = [];
      vi.mocked(fetchChildcareEntryDialog).mockImplementation(async () => {
        const fetch = Promise.withResolvers<ChildcareEntryDialogComponent>();
        fetches.push(fetch);
        return await fetch.promise;
      });
      load([housing, salary]);
      const { rerender } = render(<BudgetContainer />);
      handOver(401, rerender);
      handOver(525, rerender);
      await act(async () => fetches[0]?.reject(new Error("offline")));
      expect(screen.queryByRole("alert")).toBeNull();
      await act(async () => fetches[1]?.resolve(form));
      expect(dialogAmount()).toBe("525");
    });
  });

  describe("a change sent here by a plan", () => {
    const plan = "00000000-0000-4000-8000-000000000100";
    const change = "00000000-0000-4000-8000-000000000031";
    const course: PlanChange = {
      id: change,
      kind: "add",
      name: "Course",
      category: "expenses",
      isIncome: false,
      isEssential: false,
      amount: 90,
      frequency: "monthly",
      startMonth: "2099-04",
      endMonth: null,
    };
    const send = (over: object = {}) => {
      load([housing, salary]);
      mockLoaderData = {
        ...mockLoaderData,
        planUse: { planId: plan, changeId: change, change: course, failed: false, ...over },
      };
      return render(withToasts(<BudgetContainer />));
    };

    it("opens the form filled in, leaves the address, and says where a saved line went", async () => {
      const { kind: _kind, ...line } = course;
      vi.mocked(apiFetch).mockResolvedValueOnce(row({ ...line, id: "new" }));
      send();
      await screen.findByRole("dialog");
      expect(dialogAmount()).toBe("90");
      const clear = mockSetSearchParams.mock.lastCall?.[0];
      expect(clear?.(new URLSearchParams(`plan=${plan}&change=${change}&view=x`))?.toString()).toBe(
        "view=x",
      );
      expect(apiFetch).not.toHaveBeenCalled();
      press("Save");
      expect(await screen.findByText(PLAN_USE.used)).toBeDefined();
      expect(vi.mocked(apiFetch).mock.lastCall).toEqual([
        "/budget-entries",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            name: "Course",
            amount: 90,
            startMonth: "2099-04",
            fromPlan: { planId: plan, changeId: change },
          }),
        }),
      ]);
      const upcoming = screen.getByTestId("budget-upcoming");
      await waitFor(() => expect(upcoming.contains(document.activeElement)).toBe(true));
    });

    it("Cancel closes it and saves nothing", async () => {
      send();
      await screen.findByRole("dialog");
      press("Cancel");
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(apiFetch).not.toHaveBeenCalled();
    });

    it("says it could not be opened when the plans could not be read", async () => {
      send({ change: null, failed: true });
      expect(await screen.findByText(WIZARD.openFailed)).toBeDefined();
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  describe("saves that fail", () => {
    it("opening the Add category form keeps the message about an entry that was not deleted", async () => {
      load([housing, salary]);
      vi.mocked(apiFetch).mockRejectedValueOnce(new Error("offline"));
      render(<BudgetContainer />);
      pressEdit();
      press("Delete Mortgage");
      press("Delete entry");
      expect(await screen.findByText(EDITOR.deleteFailed)).toBeDefined();
      fireEvent.click(screen.getByTestId("budget-editor-add-category-btn"));
      expect(screen.getByText("Add budget category")).toBeDefined();
      expect(screen.getByText(EDITOR.deleteFailed)).toBeDefined();
    });

    it("after a conflict the page shows the rows the server sends back", async () => {
      const saved = { ...housing, createdAt: "2026-06-01T08:00:00.000Z" };
      load([housing, salary]);
      vi.mocked(apiFetch).mockRejectedValueOnce(
        new BackendError(kindFromStatus(412), "/budget-entries/b-1", 412),
      );
      vi.spyOn(globalThis, "fetch").mockResolvedValue(
        Response.json([
          {
            ...saved,
            id: "00000000-0000-4000-8000-000000000001",
            name: "Joint mortgage",
            updatedAt: "2026-06-02T08:00:00.000Z",
          },
        ]),
      );
      render(<BudgetContainer />);
      pressEdit();
      const name = screen.getByLabelText<HTMLInputElement>("Name of Mortgage");
      fireEvent.change(name, { target: { value: "Home loan" } });
      fireEvent.blur(name);
      expect(await screen.findByLabelText("Name of Joint mortgage")).toBeDefined();
      expect(screen.queryByLabelText("Name of Salary")).toBeNull();
      expect(screen.getByText(/changed somewhere else/)).toBeDefined();
    });

    it("an amount typed for an entry deleted elsewhere is still sent, with no version to match", async () => {
      load([housing, salary]);
      vi.mocked(apiFetch).mockRejectedValueOnce(
        new BackendError(kindFromStatus(404), "/budget-entries/b-2", 404),
      );
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      const { rerender } = render(<BudgetContainer />);
      press("Add common budget items");
      await act(async () => press(/Next/));
      const amount = screen.getByDisplayValue("4,000");
      fireEvent.focus(amount);
      fireEvent.change(amount, { target: { value: "4100" } });
      load([housing]);
      rerender(<BudgetContainer />);
      await act(async () => press(/Next/));
      expect(apiFetch).toHaveBeenCalledWith(
        "/budget-entries/b-2",
        expect.objectContaining({ method: "PATCH", body: { amount: 4100 }, ifMatch: undefined }),
      );
      expect(screen.getByText(EDITOR.saveFailed)).toBeDefined();
    });
  });

  describe("the person's own categories", () => {
    it("a category just added is the one open when editing is finished", async () => {
      load([housing, salary]);
      vi.mocked(apiFetch).mockResolvedValueOnce({ success: true, categories: ["pets"] });
      const { rerender } = render(<BudgetContainer />);
      pressEdit();
      addCategory("Pets");
      await waitFor(() => expect(screen.queryByTestId("new-category-name-input")).toBeNull());
      load([housing, salary, vet], { customBudgetCategories: ["pets"] });
      rerender(<BudgetContainer />);
      pressFinish();
      expect(isOpen("pets")).toBe("true");
      expect(isOpen("housing")).toBe("false");
    });

    it("removing a category closes it, and only it", async () => {
      const profile = { customBudgetCategories: ["pets", "gifts"] };
      load([housing, vet], profile);
      const { rerender } = render(<BudgetContainer />);
      fireEvent.click(category("pets"));
      load([housing], profile);
      rerender(<BudgetContainer />);
      pressEdit();
      await act(async () => press("Remove gifts"));
      load([housing, vet]);
      rerender(<BudgetContainer />);
      pressFinish();
      // Another category went: this one is still open.
      expect(isOpen("pets")).toBe("true");
      load([housing]);
      rerender(<BudgetContainer />);
      pressEdit();
      await act(async () => press("Remove pets"));
      load([housing, vet]);
      rerender(<BudgetContainer />);
      pressFinish();
      expect(isOpen("pets")).toBe("false");
    });
  });

  describe("focus after a note about an account is answered", () => {
    it.each([
      ["+car & van+", "car-van"],
      ["Van 2", "van-2"],
      ["!!!", "category"],
    ])("Keep my own figure goes to the row of a category named %s", (name, slug) => {
      load([housing, loanPayment(name)], {}, [carLoan]);
      render(<BudgetContainer />);
      const runFrames = holdFrames();
      press("Keep my own figure");
      runFrames();
      expect(document.activeElement).toBe(category(slug));
      expect(document.activeElement?.textContent).toContain(name);
    });

    it("Keep my own figure goes to the Other row when the category is inside it, closed", () => {
      load(
        [housing, row({ id: "b-pets", name: "Vet", category: "pets" }), loanPayment("gifts")],
        {},
        [carLoan],
      );
      render(<BudgetContainer />);
      const runFrames = holdFrames();
      press("Keep my own figure");
      runFrames();
      expect(document.activeElement).toBe(screen.getByTestId("budget-group-other"));
    });

    it("Link goes to the Debt row, with or without somewhere to say Saved", async () => {
      load([housing, loanPayment("bills")], {}, [carLoan]);
      vi.mocked(apiFetch).mockResolvedValueOnce(
        row({
          id: "b-loan",
          name: "Car loan payment",
          category: "debt",
          amount: 0,
          linkKind: "debt",
          linkAccountId: "acc-loan",
        }),
      );
      render(<BudgetContainer />);
      press("Link to Car loan");
      await waitFor(() => expect(document.activeElement).toBe(category("debt")));
    });
  });

  it("says the Household view could not open, tries again, and Me is there throughout", async () => {
    mockLoaderData = { budgetEntries: [housing], householdBudget: { withName: "Sam" } };
    render(<BudgetContainer />);
    fireEvent.mouseDown(await screen.findByRole("tab", { name: "Household" }));
    await screen.findByRole("button", { name: "Try again" });
    expect(screen.getByText(/could not open the household view/)).toBeDefined();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Me" }));
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(category("housing")).not.toBeNull();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Household" }));
    const again = await screen.findByRole("button", { name: "Try again" });
    connection.offline = false;
    fireEvent.click(again);
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "Household" }));
    expect(await screen.findByText("The household budget")).toBeDefined();
  });
});
