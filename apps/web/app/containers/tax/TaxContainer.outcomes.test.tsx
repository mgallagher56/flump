import type { TaxRecord } from "@flump/finance-engine";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import TaxContainer from "./TaxContainer";

/**
 * What the person sees in the cases a mutation run showed TaxContainer.test.tsx does not check:
 * where a failed save and a receipt that did not save are said, the counts beside each income
 * source, and deleting a year whose records have already gone.
 */

type Sent = { fields: Record<string, string>; answer: (data: object) => void };

const router = vi.hoisted(() => ({ loaderData: {} as object, sent: [] as Array<Sent> }));

vi.mock("react-router", async () => {
  const { useState } = await vi.importActual<typeof import("react")>("react");
  return {
    ...(await vi.importActual<typeof import("react-router")>("react-router")),
    useInRouterContext: () => false,
    useLoaderData: () => router.loaderData,
    useRevalidator: () => ({ revalidate: vi.fn(), state: "idle" }),
    useRouteLoaderData: () => undefined,
    useSearchParams: () => [new URLSearchParams(), vi.fn()],
    // Each fetcher keeps its own answer, as React Router's do.
    useFetcher: () => {
      const [data, answer] = useState<object>();
      return {
        data,
        state: "idle",
        submit: (fields: Sent["fields"]) => router.sent.push({ fields, answer }),
      };
    },
    Link: ({
      to,
      children,
      className,
    }: {
      to: string;
      children: ReactNode;
      className?: string;
    }) => (
      <a className={className} href={to}>
        {children}
      </a>
    ),
  };
});

const profile = {
  id: "u1",
  annualSalary: 30_000,
  employmentType: "employed",
  taxRegion: "ENGLAND",
  country: "GB",
  enabledPages: ["accounts", "tax"],
  introsSeen: ["tax"],
};

const record = (over: Partial<TaxRecord>): TaxRecord => ({
  id: "r1",
  userId: "u1",
  name: "Flat rent",
  source: "rental",
  type: "income",
  category: "rental_income",
  amount: 9000,
  frequency: "one-off",
  date: "2026-05-01",
  endDate: null,
  notes: null,
  receiptFilename: null,
  receiptMimeType: null,
  receiptData: null,
  createdAt: "2026-05-01T00:00:00Z",
  updatedAt: "2026-05-01T00:00:00Z",
  ...over,
});
const rent = record({});
const cost = (over: Partial<TaxRecord>) =>
  record({ type: "expense", category: "rent_rates_insurance", amount: 100, ...over });
const job = (over: Partial<TaxRecord>) =>
  record({ source: "self-employed", category: "self_employed_income", amount: 500, ...over });

/** A buy-to-let mortgage with a balance for every month, so the page offers its interest. */
const mortgage = {
  id: "m1",
  name: "Flat 2 mortgage",
  type: "Mortgage",
  accountSubtype: "btl_mortgage",
  interestRate: 4.5,
  balance: -150_000,
  details: Array.from({ length: 12 }, (_, i) => ({
    year: i < 9 ? 2026 : 2027,
    month: ((i + 3) % 12) + 1,
    value: -150_000,
  })),
};

const load = (records: Array<TaxRecord>, more: object = {}) => {
  router.loaderData = { records, accounts: [], userProfile: profile, ...more };
};
const show = (records: Array<TaxRecord>, more: object = {}) => {
  load(records, more);
  return render(<TaxContainer />);
};
const answer = (data: object) => act(async () => router.sent.at(-1)?.answer(data));
const openRent = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Flat rent" }));
  return await screen.findByRole("dialog", { name: "Edit record" });
};
const openRecords = () => fireEvent.click(screen.getByRole("button", { name: /^Records$/ }));
/** Alerts outside any dialog: the page's own. */
const pageAlerts = () =>
  [...document.querySelectorAll('[role="alert"]')].flatMap((alert) =>
    alert.closest('[role="dialog"]') ? [] : [alert.textContent],
  );
/** The counts under an income source's heading in the records drawer. */
const counts = (source: string) =>
  screen.getByRole("heading", { level: 3, name: source }).nextElementSibling?.textContent;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-06-15T12:00:00Z"));
  router.sent = [];
});
afterEach(() => {
  vi.useRealTimers();
});

describe("TaxContainer: where a save that went wrong is said", () => {
  it("says a failed calculated figure on the page, but not behind the open workings", async () => {
    show([rent], { accounts: [mortgage] });
    expect(pageAlerts()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: /^Add this estimate as a record/ }));
    await answer({ success: false, error: "We could not save that." });
    expect(pageAlerts()).toEqual(["We could not save that."]);
    fireEvent.click(screen.getByRole("button", { name: /How the estimate is worked out/ }));
    expect(screen.getByRole("dialog")).toBeDefined();
    expect(pageAlerts()).toEqual([]);
  });

  it("says a failed edit once, in the dialog that is still open", async () => {
    show([rent]);
    openRecords();
    const dialog = await openRent();
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await answer({ success: false, error: "We could not save that." });
    expect(within(dialog).getByText("We could not save that.")).toBeDefined();
    expect(pageAlerts()).toEqual([]);
  });

  it("says on the page that a receipt did not save, until a dialog opens over it", async () => {
    show([rent]);
    openRecords();
    fireEvent.click(within(await openRent()).getByRole("button", { name: "Save changes" }));
    await answer({ success: true, receiptError: "The receipt did not save." });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(pageAlerts()).toEqual(["The receipt did not save."]);
    await openRent();
    expect(pageAlerts()).toEqual([]);
  });

  it("offers Plus on the page when the receipt was over the free limit, until a dialog opens", async () => {
    show([rent]);
    expect(screen.queryByTestId("plus-prompt")).toBeNull();
    openRecords();
    fireEvent.click(within(await openRent()).getByRole("button", { name: "Save changes" }));
    await answer({ success: true, plusPrompt: "receipts" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByTestId("plus-prompt")).toBeDefined();
    await openRent();
    expect(screen.queryByTestId("plus-prompt")).toBeNull();
  });
});

describe("TaxContainer: the records drawer", () => {
  it("counts each source's own income and expenses for the year shown", () => {
    show([
      rent,
      cost({ id: "c1", name: "Insurance" }),
      cost({ id: "c2", name: "Repairs" }),
      // Began last year and still repeats, so it counts this year too.
      cost({ id: "c3", name: "Ground rent", frequency: "monthly", date: "2025-06-01" }),
      cost({ id: "c4", name: "Old boiler", date: "2025-06-01" }),
      job({ id: "j1", name: "Logo" }),
      job({ id: "j2", name: "Website" }),
    ]);
    openRecords();
    expect(counts("Rental property")).toBe("1 income, 3 expenses");
    expect(counts("Self-employed")).toBe("2 income");
  });

  it("sends nothing when the year's records went while its delete was being confirmed", async () => {
    const user = userEvent.setup();
    const lastYear = job({ id: "j0", name: "Old job", date: "2025-06-01" });
    const page = show([rent, lastYear]);
    await user.click(screen.getByRole("button", { name: "More for 2026/27" }));
    await user.click(
      await screen.findByRole("menuitem", { name: "Delete all records for 2026/27" }),
    );
    load([lastYear]);
    page.rerender(<TaxContainer />);
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete records" }),
    );
    expect(router.sent).toEqual([]);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });
});

describe("TaxContainer: this year and other years", () => {
  it("shares its bill with the Home card for the current year only", () => {
    const { container } = show([rent, record({ id: "r0", date: "2025-05-01" })]);
    // The link that carries the figure across pages has no text, so only its marker can be read.
    const shared = () => container.querySelectorAll('[data-shared-figure="tax-due"]').length;
    expect(shared()).toBe(1);
    fireEvent.change(screen.getByLabelText("Tax year"), { target: { value: "2025/26" } });
    expect(shared()).toBe(0);
  });

  it("offers a receipt from Google Drive when the loader sends its config and the area is on", async () => {
    load([rent], { driveReceipts: { clientId: "client", apiKey: "key", projectNumber: "1" } });
    render(
      <RolloutFeaturesContext.Provider value={["driveReceipts"]}>
        <TaxContainer />
      </RolloutFeaturesContext.Provider>,
    );
    openRecords();
    expect(
      within(await openRent()).getByRole("button", { name: "Choose from Google Drive" }),
    ).toBeDefined();
  });
});
