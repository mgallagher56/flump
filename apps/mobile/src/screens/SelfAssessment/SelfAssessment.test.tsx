import { CreateTaxRecordRequest, UpdateTaxRecordRequest } from "@flump/api-contract";
import type { TaxRecordDto } from "@flump/api-contract";
import { SECTION_INTRO_CLOSE, SECTION_INTRO_COPY } from "@flump/copy/intro";
import { act, fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import * as Crypto from "expo-crypto";
import type { ReactElement } from "react";
import { AccessibilityInfo, Alert, Linking, ScrollView, StyleSheet } from "react-native";
import { OFFLINE_HEADING } from "../../copy/auth";
import { OFFLINE_EDITS, SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { fail, fakeApi, fakePage, testQueryClient, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { OutboxProvider } from "../../data/OutboxProvider";
import type { ReceiptDevice } from "../../data/receiptFiles";
import { NOW } from "../../features/check-in/checkInTestData";
import {
  EMPLOYED,
  IDS,
  profileWith,
  SELF_EMPLOYED,
  SHARES_DIFFER,
  taxRecord,
  TRADING,
} from "../../features/tax/selfAssessmentTestData";
import { ShellContext } from "../../navigation/shell";
import { savedFrom } from "../../testing/bodies";
import { propHandler } from "../../testing/hostTree";
import { keptProfileEdit, memoryOutboxDevice } from "../../testing/outboxDevice";
import { pageContentSide } from "../../testing/pageSide";
import { layOutScreen } from "../../testing/pageWidth";
import { chooseReceiptSource } from "../../testing/receiptSource";
import { viewStyle } from "../../testing/styles";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SelfAssessment, SelfAssessmentOff } from "./SelfAssessment";

type Api = ReturnType<typeof fakeApi>;

interface Case {
  profile?: ReturnType<typeof profileWith>;
  records?: ReadonlyArray<TaxRecordDto>;
  accounts?: ReadonlyArray<unknown>;
  overrides?: Record<string, FakeRoute>;
}

/** The three reads the page makes, answered from one case. */
function routesFor({
  profile = SELF_EMPLOYED,
  records = TRADING,
  accounts = [],
  overrides = {},
}: Case = {}) {
  return {
    "GET /user-profile": () => profile,
    "GET /tax-records": () => records,
    "GET /accounts": () => accounts,
    ...overrides,
  };
}

const sale = (id: string, date: string, amount: number) =>
  taxRecord({ id, amount, frequency: "one-off", date });

async function selfAssessment(
  api: Api,
  {
    offline = false,
    phone,
    receipts = null,
  }: {
    offline?: boolean;
    /** The phone's receipt side (pickers, upload, viewer); none by default. */
    receipts?: ReceiptDevice | null;
    /** A phone that keeps changes to send later (`OutboxProvider`); none by default. */
    phone?: ReturnType<typeof memoryOutboxDevice>;
  } = {},
) {
  const props = {
    onOpenSource: jest.fn(),
    onOpenPay: jest.fn(),
    onOpenAccounts: jest.fn(),
  };
  const queryClient = testQueryClient();
  const keeping = (isOffline: boolean, page: ReactElement) =>
    phone ? (
      <OutboxProvider
        device={phone.device}
        api={api.client}
        queryClient={queryClient}
        offline={isOffline}
      >
        {page}
      </OutboxProvider>
    ) : (
      page
    );
  const build = (isOffline: boolean) =>
    withApi(
      keeping(
        isOffline,
        <ThemeProvider scheme="light">
          <ShellContext.Provider
            value={{
              offline: isOffline,
              signOut: jest.fn(),
              retry: jest.fn(),
              marketingOrigin: "https://m.test.invalid",
              webAppOrigin: "https://app.test.invalid",
            }}
          >
            <SelfAssessment
              onSignOut={jest.fn()}
              marketingOrigin="https://m.test.invalid"
              now={NOW}
              {...props}
            />
          </ShellContext.Provider>
        </ThemeProvider>,
      ),
      api.client,
      queryClient,
      receipts,
    ).ui;
  const view = await render(build(offline));
  return {
    ...props,
    queryClient,
    setOffline: (next: boolean) => view.rerender(build(next)),
  };
}

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));

/** Opens the self-employed record's sheet from the records drawer. */
const openTradingRecord = async () => {
  await screen.findByTestId("self-assessment-hero");
  await user().press(screen.getByTestId("self-assessment-records-toggle"));
  await user().press(
    screen.getByTestId(`self-assessment-records-self-employed-list-${IDS.trading}`),
  );
  expect(await screen.findByTestId("tax-record-sheet")).toBeOnTheScreen();
};

/** The cursor a page was asked for, if any. */
const cursorOf = (query: unknown): string | undefined =>
  typeof query === "object" &&
  query !== null &&
  "cursor" in query &&
  typeof query.cursor === "string"
    ? query.cursor
    : undefined;

/** The keys a request body names. */
const keysOf = (body: unknown): Array<string> =>
  typeof body === "object" && body !== null ? Object.keys(body) : [];

/**
 * By hand, 2026/27 England rates (web's `TaxContainer.characterisation.test.tsx` pins the same):
 * £2,000 a month from 6 April 2026 is £24,000. No expenses, so the £1,000 trading allowance is
 * used: profit £23,000. Taxable £23,000 - £12,570 = £10,430; Income Tax 20% = £2,086. Class 4 NI
 * 6% of (£23,000 - £12,570) = £625.80. Bill £2,711.80, £2,712 to the pound. The bill is £1,000 or
 * more, so two payments on account of half the bill (£1,355.90, £1,356): January is the bill plus
 * the first, £2,711.80 + £1,355.90 = £4,067.70, £4,068; July £1,356. Due 31 January 2028.
 */
const TRADING_HERO =
  "Estimated bill, Unverified estimate, £2,712, The estimate uses the trading allowance, which is more than the expenses you recorded.";

beforeAll(async () => {
  // The first render in a file loads the engine and React Native's components (as Pay's).
  await selfAssessment(fakeApi(routesFor()));
  await screen.findByTestId("self-assessment-hero");
  await screen.unmount();
}, 30_000);

const introSheet = () =>
  screen.queryByTestId("section-intro-sheet", { includeHiddenElements: true });

describe("SelfAssessment", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe("first-visit intro", () => {
    const UNSEEN = profileWith({ ...SELF_EMPLOYED, introsSeen: ["tour"] });

    it("shows once while the switch is on; Close saves it as seen", async () => {
      const api = fakeApi(
        routesFor({
          profile: UNSEEN,
          overrides: { "PATCH /user-profile": (body) => savedFrom(UNSEEN, body) },
        }),
      );
      await selfAssessment(api);
      await screen.findByTestId("self-assessment-hero");
      expect(
        await screen.findByRole("header", { name: SECTION_INTRO_COPY.tax.title }),
      ).toBeOnTheScreen();
      await user().press(screen.getByRole("button", { name: SECTION_INTRO_CLOSE }));
      await settle();
      expect(api.calls.filter((c) => c.method === "PATCH")).toEqual([
        expect.objectContaining({ body: { introsSeen: ["tour", "tax"] } }),
      ]);
      expect(introSheet()).toBeNull();
    });

    it("its action opens adding a first record once the sheet has gone", async () => {
      const api = fakeApi(
        routesFor({
          profile: UNSEEN,
          overrides: { "PATCH /user-profile": (body) => savedFrom(UNSEEN, body) },
        }),
      );
      await selfAssessment(api);
      await screen.findByRole("header", { name: SECTION_INTRO_COPY.tax.title });
      // What iOS calls once the intro's sheet has finished closing.
      const finishedClosing = propHandler(introSheet() ?? undefined, "onDismiss");
      await user().press(screen.getByRole("button", { name: SECTION_INTRO_COPY.tax.action }));
      await act(async () => finishedClosing());
      expect(await screen.findByTestId("tax-record-sheet")).toBeOnTheScreen();
    });

    it("never shows once seen", async () => {
      const api = fakeApi(
        routesFor({ profile: profileWith({ ...SELF_EMPLOYED, introsSeen: ["tour", "tax"] }) }),
      );
      await selfAssessment(api);
      await screen.findByTestId("self-assessment-hero");
      expect(introSheet()).toBeNull();
    });
  });

  describe("phone equals web", () => {
    it("£24,000 of trading income: bill £2,712, January £4,068, July £1,356", async () => {
      await selfAssessment(fakeApi(routesFor()));
      expect(await screen.findByLabelText(TRADING_HERO)).toBeOnTheScreen();
      expect(
        screen.getByLabelText("Income outside PAYE, £24,000, Before expenses, this tax year"),
      ).toBeOnTheScreen();
      // No expenses: web's words in place of a figure, with its action.
      expect(screen.getByText("No expenses recorded")).toBeOnTheScreen();
      expect(screen.getByTestId("self-assessment-add-expense")).toBeOnTheScreen();
      expect(
        screen.getByLabelText(
          "Bill due, 31 Jan 2028, This year's bill and a first payment on account",
        ),
      ).toBeOnTheScreen();
      // Closed until asked for: the page's first view keeps to the bill and its sources.
      expect(screen.queryByTestId("tax-workings")).toBeNull();
      await user().press(screen.getByRole("button", { name: "How the estimate is worked out" }));
      expect(
        within(screen.getByTestId("self-assessment-workings-sheet")).getByRole("header", {
          name: "How the estimate is worked out",
        }),
      ).toBeOnTheScreen();
      expect(
        screen.getByLabelText(
          "Due 31 January 2028, £4,068, This year's bill plus the first payment towards next year",
        ),
      ).toBeOnTheScreen();
      expect(
        screen.getByLabelText("Due 31 July 2028, £1,356, Second payment on account"),
      ).toBeOnTheScreen();
      expect(screen.getByText("Estimated tax bill")).toBeOnTheScreen();
      // The saved salary, never a typed one (decision 4), with the way to the Pay tab.
      expect(screen.getByTestId("tax-workings")).toBeOnTheScreen();
      // Both links look like text, but each target is 48 by 48 (Pressable's floor, S13 device check).
      for (const id of ["self-assessment-add-expense", "tax-workings-edit-salary"]) {
        expect(StyleSheet.flatten(screen.getByTestId(id).props.style)).toMatchObject({
          minHeight: 48,
          minWidth: 48,
        });
      }
    });

    it("the source row opens its page on the year, and its total is after expenses", async () => {
      const { onOpenSource } = await selfAssessment(fakeApi(routesFor()));
      await screen.findByLabelText(TRADING_HERO);
      // One source: web shows its record count and no total (the hero holds the figure).
      const row = screen.getByTestId("self-assessment-source-self-employed");
      expect(row.props.accessibilityLabel).toBe("Self-employed, 1 record");
      // Jest's window is at 200% text: the row stacks and the name breaks only between words
      // ("Self-employ / ed", S13 device check at 320 points).
      expect(StyleSheet.flatten(row.props.style)).toMatchObject({ alignItems: "flex-start" });
      const words = screen.getByTestId("self-assessment-source-self-employed-words");
      const name = within(words).getByText("Self-employed").props;
      expect(name.numberOfLines).toBeUndefined();
      expect(name.onTextLayout).toBeDefined();
      await user().press(row);
      expect(onOpenSource).toHaveBeenCalledWith("self-employed", "2026-27");
    });

    it("shares differ: bill £6,240, web's notice at the foot, opening the rental records", async () => {
      const { onOpenSource } = await selfAssessment(
        fakeApi(
          routesFor({
            profile: EMPLOYED,
            records: SHARES_DIFFER.records,
            accounts: SHARES_DIFFER.accounts,
          }),
        ),
      );
      // By hand (web's characterisation pins £6,240): rent counted in full £1,500 x 12 = £18,000,
      // plus Flat B's 25% of £1,000 x 12 = £3,000, is £21,000. The £60,000 salary already uses the
      // allowance and basic band, so the rent is taxed at 40%: £8,400. Mortgage interest is not
      // deducted but gives a 20% credit: 20% of £900 x 12 = £10,800 is £2,160. £8,400 - £2,160 =
      // £6,240. Income after expenses £21,000 - £10,800 = £10,200.
      expect(
        await screen.findByLabelText(
          "Estimated bill, Unverified estimate, £6,240, Income Tax and National Insurance on this income",
        ),
      ).toBeOnTheScreen();
      expect(
        screen.getByLabelText("Income outside PAYE, £21,000, Before expenses, this tax year"),
      ).toBeOnTheScreen();
      expect(
        screen.getByLabelText(
          "Income after expenses, £10,200, Your income less the expenses you recorded",
        ),
      ).toBeOnTheScreen();
      const notice = screen.getByTestId("self-assessment-notice");
      expect(
        within(notice).getByText(
          /^Unverified estimate\. These tax figures have not yet been checked and signed off\. Check them with HMRC before you rely on them\. Your rental properties have different shares\. Link each rental record to its property so the right share is used\. /,
        ),
      ).toBeOnTheScreen();
      await user().press(screen.getByTestId("self-assessment-share-records"));
      expect(onOpenSource).toHaveBeenCalledWith("rental", "2026-27");
      // The phone never offers to add the property here: the properties exist.
      expect(screen.queryByTestId("self-assessment-share-accounts")).toBeNull();
    });
  });

  describe("states", () => {
    it("loading: nothing for 200ms, then the skeleton; never a figure", async () => {
      const api = fakeApi(
        routesFor({ overrides: { "GET /tax-records": () => new Promise(() => {}) } }),
      );
      await selfAssessment(api);
      await settle();
      expect(screen.queryByTestId("self-assessment-hero-loading")).toBeNull();
      await act(async () => jest.advanceTimersByTimeAsync(200));
      expect(screen.getByTestId("self-assessment-hero-loading")).toBeOnTheScreen();
      expect(screen.queryByText(/£/)).toBeNull();
    });

    it("off: web's one button, which saves the switch; no record is read", async () => {
      const off = profileWith({ ...SELF_EMPLOYED, enabledPages: ["accounts", "budget"] });
      const patch = jest.fn((body: unknown) =>
        Object.assign({}, off, body, { updatedAt: "2026-11-20T12:05:00.000Z" }),
      );
      const api = fakeApi(routesFor({ profile: off, overrides: { "PATCH /user-profile": patch } }));
      await selfAssessment(api);
      expect(await screen.findByTestId("self-assessment-off")).toBeOnTheScreen();
      expect(
        screen.getByText(
          "Self Assessment is for income outside PAYE, such as self-employment or rent",
        ),
      ).toBeOnTheScreen();
      expect(api.calls.some((c) => c.path === "/tax-records")).toBe(false);
      await user().press(screen.getByRole("button", { name: "Turn on Self Assessment" }));
      await settle();
      expect(patch).toHaveBeenCalledTimes(1);
      expect(patch).toHaveBeenCalledWith(
        expect.objectContaining({ enabledPages: ["accounts", "budget", "tax"] }),
      );
      expect(await screen.findByLabelText(TRADING_HERO)).toBeOnTheScreen();
    });

    it("off: a switch kept on this phone (Flump could not be reached) shows the page, no error", async () => {
      const off = profileWith({ ...SELF_EMPLOYED, enabledPages: ["accounts", "budget"] });
      const patch = jest.fn(() => fail("unavailable"));
      const api = fakeApi(routesFor({ profile: off, overrides: { "PATCH /user-profile": patch } }));
      const phone = memoryOutboxDevice();
      await selfAssessment(api, { phone });
      expect(await screen.findByTestId("self-assessment-off")).toBeOnTheScreen();
      await user().press(screen.getByRole("button", { name: "Turn on Self Assessment" }));
      await settle();
      // Tried, then kept (sent again as Flump answers reads, still out of reach here).
      expect(patch).toHaveBeenCalled();
      expect(phone.saved()).toMatchObject([
        { kind: "profile.update", body: { enabledPages: ["accounts", "budget", "tax"] } },
      ]);
      expect(screen.queryByText("We could not turn on Self Assessment. Try again.")).toBeNull();
      expect(await screen.findByLabelText(TRADING_HERO)).toBeOnTheScreen();
    });

    it("off on its own: a switch kept on this phone never says it failed", async () => {
      const off = profileWith({ ...SELF_EMPLOYED, enabledPages: ["accounts", "budget"] });
      const api = fakeApi(
        routesFor({
          profile: off,
          overrides: { "PATCH /user-profile": () => fail("unavailable") },
        }),
      );
      const phone = memoryOutboxDevice();
      const queryClient = testQueryClient();
      // The button as the page holds it, before the page reads the kept profile again.
      await render(
        withApi(
          <OutboxProvider
            device={phone.device}
            api={api.client}
            queryClient={queryClient}
            offline={false}
          >
            <SelfAssessmentOff profile={off} />
          </OutboxProvider>,
          api.client,
          queryClient,
        ).ui,
      );
      await settle();
      await user().press(screen.getByRole("button", { name: "Turn on Self Assessment" }));
      await settle();
      expect(phone.saved()).toHaveLength(1);
      expect(screen.queryByText("We could not turn on Self Assessment. Try again.")).toBeNull();
    });

    it("empty: web's empty state and the add menu, no figures", async () => {
      await selfAssessment(fakeApi(routesFor({ records: [] })));
      expect(await screen.findByTestId("self-assessment-empty")).toBeOnTheScreen();
      expect(
        screen.getByText("Add income outside PAYE to see an estimated tax bill"),
      ).toBeOnTheScreen();
      expect(screen.getByRole("button", { name: "Add income or expense" })).toBeOnTheScreen();
      expect(screen.queryByTestId("self-assessment-hero")).toBeNull();
      expect(screen.queryByTestId("self-assessment-notice")).toBeNull();
    });

    it("a failed read: the error with Try again, never the empty state or £0", async () => {
      let failing = true;
      const api = fakeApi(
        routesFor({
          overrides: {
            "GET /tax-records": () => (failing ? fail("unavailable", 503) : TRADING),
          },
        }),
      );
      await selfAssessment(api);
      // The read is tried three times (1 s, then 2 s apart) before it fails.
      await act(async () => jest.advanceTimersByTimeAsync(5000));
      expect(await screen.findByTestId("self-assessment-error")).toBeOnTheScreen();
      expect(screen.queryByTestId("self-assessment-empty")).toBeNull();
      expect(screen.queryByText(/£0/)).toBeNull();
      failing = false;
      await user().press(screen.getByTestId("self-assessment-retry"));
      expect(await screen.findByLabelText(TRADING_HERO)).toBeOnTheScreen();
    });

    it("terms not accepted: the terms screen", async () => {
      await selfAssessment(
        fakeApi(
          routesFor({
            overrides: { "GET /user-profile": () => fail("forbidden", 403, "terms_not_accepted") },
          }),
        ),
      );
      expect(await screen.findByTestId("terms-retry")).toBeOnTheScreen();
      expect(screen.queryByTestId("self-assessment-error")).toBeNull();
    });

    it("out of step: a record this version cannot read is the out-of-step error", async () => {
      await selfAssessment(
        fakeApi(
          routesFor({
            overrides: { "GET /tax-records": () => [{ ...TRADING[0], amount: "lots" }] },
          }),
        ),
      );
      expect(await screen.findByTestId("self-assessment-error")).toBeOnTheScreen();
      expect(screen.queryByText(/£/)).toBeNull();
    });

    it("offline: the Offline screen, never stale or partial figures", async () => {
      const api = fakeApi(routesFor());
      await selfAssessment(api, { offline: true });
      expect(await screen.findByText(OFFLINE_HEADING)).toBeOnTheScreen();
      expect(screen.queryByText(/£/)).toBeNull();
      expect(api.calls).toEqual([]);
    });

    it("a refused year never shows £0: its refusal line and no rates sentence", async () => {
      // A Scottish taxpayer in 2027/28, which has no Scottish rates yet: the engine refuses.
      const scottish = profileWith({ ...SELF_EMPLOYED, taxRegion: "SCOTLAND" });
      const next = taxRecord({ id: IDS.expense, name: "Teaching", date: "2027-05-01" });
      await selfAssessment(fakeApi(routesFor({ profile: scottish, records: [...TRADING, next] })));
      await screen.findByTestId("self-assessment-hero");
      await user().press(screen.getByRole("radio", { name: "2027/28" }));
      expect(screen.queryByText("£0")).toBeNull();
      expect(screen.queryByTestId("self-assessment-hero-figure")).toBeNull();
      expect(
        screen.getByText(
          "Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year.",
        ),
      ).toBeOnTheScreen();
      expect(screen.queryByTestId("tax-rates-status-banner")).toBeNull();
      expect(screen.queryByTestId("self-assessment-notice")).toBeNull();
    });
  });

  describe("pagination", () => {
    it("reads every page: two pages make one list and one bill", async () => {
      // The second page holds the same £2,000 a month split in two: £1,200 and £800.
      const first = taxRecord({ id: IDS.trading, name: "Design work", amount: 1200 });
      const second = taxRecord({ id: IDS.rent, name: "Teaching", amount: 800 });
      const pages = jest.fn((query: unknown) =>
        cursorOf(query) === "next-1" ? fakePage([second], null) : fakePage([first], "next-1"),
      );
      const api = fakeApi(routesFor({ overrides: { "GET /tax-records": pages } }));
      await selfAssessment(api);
      expect(await screen.findByLabelText(TRADING_HERO)).toBeOnTheScreen();
      expect(pages).toHaveBeenCalledTimes(2);
      expect(pages.mock.calls[1]?.[0]).toEqual({ cursor: "next-1" });
    });

    it("a failed second page is the error, never a smaller bill", async () => {
      const first = taxRecord({ id: IDS.trading, name: "Design work", amount: 1200 });
      const pages = jest.fn((query: unknown) =>
        cursorOf(query) ? fail("server", 503) : fakePage([first], "next-1"),
      );
      await selfAssessment(fakeApi(routesFor({ overrides: { "GET /tax-records": pages } })));
      // The read is tried three times (1 s, then 2 s apart) before it fails.
      await act(async () => jest.advanceTimersByTimeAsync(5000));
      expect(await screen.findByTestId("self-assessment-error")).toBeOnTheScreen();
      expect(screen.queryByText(/£/)).toBeNull();
    });
  });

  describe("records", () => {
    it("each source group says what it holds this year, as web's heading", async () => {
      const api = fakeApi(
        routesFor({
          records: [
            ...TRADING,
            taxRecord({
              id: IDS.expense,
              name: "Laptop",
              type: "expense",
              category: "office_costs",
              amount: 900,
              frequency: "one-off",
              date: "2026-06-01",
            }),
            // An earlier year's expense: not this year's, so not counted.
            taxRecord({
              id: IDS.interest,
              name: "Old laptop",
              type: "expense",
              category: "office_costs",
              amount: 700,
              frequency: "one-off",
              date: "2025-06-01",
            }),
          ],
        }),
      );
      await selfAssessment(api);
      await screen.findByTestId("self-assessment-hero");
      await user().press(screen.getByTestId("self-assessment-records-toggle"));
      expect(screen.getByTestId("self-assessment-records-self-employed-counts")).toHaveTextContent(
        "1 income, 1 expense",
      );
      // Jest's window is at 200% text: the group's stamp keeps its 32 points, so its name has the room.
      const tile = screen.getByTestId("self-assessment-records-self-employed-tile", {
        includeHiddenElements: true,
      });
      expect(StyleSheet.flatten(tile.props.style)).toMatchObject({ width: 32, height: 32 });
    });

    it("adds a record: a POST with web's fields, one idempotency key, not linked, no receipt", async () => {
      let records: Array<TaxRecordDto> = [];
      const post = jest.fn((body: unknown) => {
        const saved = taxRecord({ id: IDS.trading, ...CreateTaxRecordRequest.parse(body) });
        records = [saved];
        return saved;
      });
      const api = fakeApi(
        routesFor({
          overrides: { "GET /tax-records": () => records, "POST /tax-records": post },
        }),
      );
      await selfAssessment(api);
      await screen.findByTestId("self-assessment-empty");
      await user().press(screen.getByRole("button", { name: "Add income or expense" }));
      await user().press(screen.getByRole("button", { name: "Self-employed income" }));
      expect(await screen.findByTestId("tax-record-sheet")).toBeOnTheScreen();
      await user().type(screen.getByTestId("tax-record-form-name"), "Design work");
      await user().type(screen.getByTestId("tax-record-form-amount"), "2000");
      await user().press(screen.getByTestId("tax-record-form-save"));
      await settle();
      const sent = api.calls.filter((c) => c.method === "POST");
      expect(sent).toHaveLength(1);
      expect(sent[0]?.body).toEqual({
        name: "Design work",
        source: "self-employed",
        type: "income",
        category: "self_employed_income",
        amount: 2000,
        date: "2026-04-06",
        frequency: "monthly",
        endDate: null,
        notes: null,
        accountId: null,
      });
      expect(keysOf(sent[0]?.body).some((k) => k.startsWith("receipt"))).toBe(false);
      expect(sent[0]?.idempotencyKey).toEqual(expect.any(String));
      expect(await screen.findByLabelText(TRADING_HERO)).toBeOnTheScreen();
      expect(screen.getByText("Saved")).toBeOnTheScreen();
    });

    it("adds a pension payment: a savings expense with its category, shown with its relief", async () => {
      const profit = taxRecord({ id: IDS.trading, name: "Design work", amount: 5000 });
      let records: Array<TaxRecordDto> = [profit];
      const post = jest.fn((body: unknown) => {
        const saved = taxRecord({ id: IDS.expense, ...CreateTaxRecordRequest.parse(body) });
        records = [profit, saved];
        return saved;
      });
      const api = fakeApi(
        routesFor({
          overrides: { "GET /tax-records": () => records, "POST /tax-records": post },
        }),
      );
      await selfAssessment(api);
      await screen.findByTestId("self-assessment-hero");
      expect(screen.queryByTestId("self-assessment-pension")).toBeNull();
      await user().press(screen.getByRole("button", { name: "Add income or expense" }));
      await user().press(screen.getByRole("button", { name: "Pension payment you make yourself" }));
      await user().type(await screen.findByTestId("pension-payment-form-amount"), "8000");
      await user().press(screen.getByText("One-off"));
      await user().press(screen.getByTestId("pension-payment-form-save"));
      await settle();
      const sent = api.calls.filter((c) => c.method === "POST");
      expect(sent).toHaveLength(1);
      expect(sent[0]?.body).toEqual({
        name: "Pension payment",
        source: "savings",
        type: "expense",
        category: "personal_pension",
        amount: 8000,
        date: "2026-04-06",
        frequency: "one-off",
        endDate: null,
        notes: null,
        accountId: null,
      });
      // £60,000 less the £1,000 trading allowance: £8,730 of it is above the 20% band, so £10,000
      // with the top-up moves all of that from 40% to 20%.
      expect(
        await screen.findByTestId("self-assessment-pension-figures-row-extra-relief"),
      ).toHaveAccessibleName(/£1,746/);
      // It is a group of its own, never a savings source.
      expect(screen.queryByTestId("self-assessment-source-savings")).toBeNull();
      await user().press(screen.getByTestId("self-assessment-records-toggle"));
      expect(screen.getByTestId("self-assessment-records-pension-counts")).toBeOnTheScreen();
    });

    it("keeps the add menu in a year that has only pension payments, and opens one in its own form", async () => {
      const payment = taxRecord({
        id: IDS.expense,
        name: "SIPP",
        source: "savings",
        type: "expense",
        category: "personal_pension",
        amount: 80,
      });
      await selfAssessment(fakeApi(routesFor({ records: [payment] })));
      expect(await screen.findByTestId("self-assessment-pension")).toBeOnTheScreen();
      expect(screen.getByRole("button", { name: "Add income or expense" })).toBeOnTheScreen();
      const toggle = screen.getByTestId("self-assessment-records-toggle");
      if (!screen.queryByText("SIPP")) {
        await user().press(toggle);
      }
      await user().press(screen.getByText("SIPP"));
      expect(await screen.findByTestId("pension-payment-form")).toBeOnTheScreen();
      expect(screen.queryByTestId("tax-record-form")).toBeNull();
    });

    it("edits a linked record: a PATCH with If-Match, an unchanged link left alone", async () => {
      const linked = taxRecord({
        id: IDS.rentB,
        name: "Flat B rent",
        source: "rental",
        category: "rental_income",
        amount: 1000,
        accountId: IDS.flatB,
        updatedAt: "2026-10-01T09:00:00.000Z",
      });
      const patch = jest.fn((body: unknown) => ({
        ...linked,
        ...UpdateTaxRecordRequest.parse(body),
        updatedAt: "2026-11-20T12:05:00.000Z",
      }));
      const api = fakeApi(
        routesFor({
          profile: EMPLOYED,
          records: [linked],
          accounts: SHARES_DIFFER.accounts,
          overrides: { [`PATCH /tax-records/${IDS.rentB}`]: patch },
        }),
      );
      await selfAssessment(api);
      await screen.findByTestId("self-assessment-hero");
      await user().press(screen.getByTestId("self-assessment-records-toggle"));
      await user().press(screen.getByTestId(`self-assessment-records-rental-list-${IDS.rentB}`));
      expect(await screen.findByTestId("tax-record-sheet")).toBeOnTheScreen();
      expect(screen.getByTestId("tax-record-form-linked-account")).toBeOnTheScreen();
      expect(screen.getByText("Flat B")).toBeOnTheScreen();
      await user().clear(screen.getByTestId("tax-record-form-amount"));
      await user().type(screen.getByTestId("tax-record-form-amount"), "1100");
      await user().press(screen.getByTestId("tax-record-form-save"));
      await settle();
      const sent = api.calls.filter((c) => c.method === "PATCH");
      expect(sent).toHaveLength(1);
      expect(sent[0]?.ifMatch).toBe('"2026-10-01T09:00:00.000Z"');
      expect(sent[0]?.body).toMatchObject({
        amount: 1100,
        name: "Flat B rent",
      });
      expect(sent[0]?.body).not.toHaveProperty("accountId");
      expect(keysOf(sent[0]?.body).some((k) => k.startsWith("receipt"))).toBe(false);
    });

    it("Add and start another: saves, then a blank record on the same date and frequency", async () => {
      let records: Array<TaxRecordDto> = [];
      const ids = [IDS.trading, IDS.expense];
      const api = fakeApi(
        routesFor({
          overrides: {
            "GET /tax-records": () => records,
            "POST /tax-records": (body) => {
              const saved = taxRecord({
                id: ids[records.length] ?? "",
                ...CreateTaxRecordRequest.parse(body),
              });
              records = [...records, saved];
              return saved;
            },
          },
        }),
      );
      await selfAssessment(api);
      await screen.findByTestId("self-assessment-empty");
      await user().press(screen.getByRole("button", { name: "Add income or expense" }));
      await user().press(screen.getByRole("button", { name: "Self-employed income" }));
      await user().type(await screen.findByTestId("tax-record-form-name"), "Design work");
      await user().type(screen.getByTestId("tax-record-form-amount"), "2000");
      await user().press(screen.getByTestId("tax-record-form-frequency-annual"));
      await user().press(screen.getByTestId("tax-record-form-save-another"));
      await settle();
      expect(screen.getByText("Design work added. Add the next record.")).toBeOnTheScreen();
      expect(screen.getByTestId("tax-record-form-name")).toHaveDisplayValue("");
      await user().type(screen.getByTestId("tax-record-form-name"), "Teaching");
      await user().type(screen.getByTestId("tax-record-form-amount"), "300");
      await user().press(screen.getByTestId("tax-record-form-save"));
      await settle();
      const sent = api.calls.filter((c) => c.method === "POST");
      expect(sent.map((c) => c.body)).toEqual([
        expect.objectContaining({ name: "Design work", frequency: "annual" }),
        expect.objectContaining({ name: "Teaching", frequency: "annual", date: "2026-04-06" }),
      ]);
      expect(sent[0]?.idempotencyKey).not.toBe(sent[1]?.idempotencyKey);
      expect(screen.queryByTestId("tax-record-sheet")).toBeNull();
    });

    it("copies last year's records into the year shown", async () => {
      const last = taxRecord({
        id: IDS.trading,
        name: "Design work",
        amount: 2000,
        date: "2025-04-06",
      });
      let records = [last];
      const api = fakeApi(
        routesFor({
          overrides: {
            "GET /tax-records": () => records,
            "POST /tax-records/bulk": () => {
              const copy = taxRecord({ ...last, id: IDS.expense, date: "2026-04-06" });
              records = [{ ...last, endDate: "2026-03-31" }, copy];
              return [copy];
            },
          },
        }),
      );
      await selfAssessment(api);
      await user().press(await screen.findByRole("button", { name: "Add income or expense" }));
      await user().press(screen.getByRole("button", { name: "Copy from last year" }));
      expect(await screen.findByTestId("copy-tax-year-sheet")).toBeOnTheScreen();
      await user().press(screen.getByTestId("copy-tax-year-copy"));
      await settle();
      expect(api.calls.find((c) => c.method === "POST")?.body).toEqual({
        records: [
          expect.objectContaining({ name: "Design work", amount: 2000, date: "2026-04-06" }),
        ],
        capPreviousRecordIds: [{ id: IDS.trading, endDate: "2026-03-31" }],
      });
      expect(screen.queryByTestId("copy-tax-year-sheet")).toBeNull();
      expect(screen.getByText("1 record copied into 2026/27")).toBeOnTheScreen();
    });

    it("a copy that fails keeps the sheet and says to check before trying again", async () => {
      await selfAssessment(
        fakeApi(
          routesFor({
            records: [taxRecord({ id: IDS.trading, date: "2025-04-06" })],
            overrides: { "POST /tax-records/bulk": () => fail("unavailable", 503) },
          }),
        ),
      );
      await user().press(await screen.findByRole("button", { name: "Add income or expense" }));
      await user().press(screen.getByRole("button", { name: "Copy from last year" }));
      await user().press(await screen.findByTestId("copy-tax-year-copy"));
      await settle();
      expect(screen.getByTestId("copy-tax-year-error")).toHaveTextContent(
        /^We could not copy those records\./,
      );
    });

    it("keeps the copy sheet, and what was typed in it, while the connection is down", async () => {
      const { setOffline } = await selfAssessment(
        fakeApi(routesFor({ records: [taxRecord({ id: IDS.trading, date: "2025-04-06" })] })),
      );
      await user().press(await screen.findByRole("button", { name: "Add income or expense" }));
      await user().press(screen.getByRole("button", { name: "Copy from last year" }));
      const name = `copy-tax-year-name-${IDS.trading}`;
      await user().type(await screen.findByTestId(name), " two");
      const typed: unknown = screen.getByTestId(name).props.value;
      expect(typed).toMatch(/ two$/);
      await setOffline(true);
      await settle();
      expect(screen.getByTestId("copy-tax-year-offline")).toHaveTextContent(SAVE_NEEDS_CONNECTION);
      await setOffline(false);
      await settle();
      expect(screen.getByTestId(name).props.value).toBe(typed);
      await user().press(screen.getByTestId("copy-tax-year-cancel"));
      await setOffline(true);
      expect(await screen.findByText(OFFLINE_HEADING)).toBeOnTheScreen();
    });

    it("says which year's records could not be deleted, after another year is picked", async () => {
      const { promise: refused, resolve: refuse } = Promise.withResolvers<void>();
      const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
      const { setOffline } = await selfAssessment(
        fakeApi(
          routesFor({
            records: [taxRecord({ id: IDS.rent, date: "2025-05-01" }), ...TRADING],
            overrides: {
              "POST /tax-records/bulk-delete": async () => {
                await refused;
                return fail("unavailable", 503);
              },
            },
          }),
        ),
      );
      await user().press(await screen.findByTestId("self-assessment-records-toggle"));
      await user().press(screen.getByRole("button", { name: "Delete all records for 2026/27" }));
      const buttons = alert.mock.calls.at(-1)?.[2] ?? [];
      await act(async () => {
        buttons.find((b) => b.text === "Delete records")?.onPress?.();
      });
      await user().press(screen.getByTestId("self-assessment-year-2025/26"));
      await setOffline(true);
      expect(screen.queryByText(OFFLINE_HEADING)).toBeNull();
      await act(async () => refuse());
      await settle();
      expect(screen.getByTestId("self-assessment-delete-year-error")).toHaveTextContent(
        "2026/27: We could not delete those records. Try again.",
      );
    });

    it("deletes a year's records once confirmed, and keeps one that started earlier", async () => {
      const early = taxRecord({ id: IDS.rent, name: "Old client", date: "2025-04-06" });
      let records = [early, ...TRADING];
      const removed = jest.fn(() => {
        records = [early];
        return { deleted: 1 };
      });
      const api = fakeApi(
        routesFor({
          overrides: {
            "GET /tax-records": () => records,
            "POST /tax-records/bulk-delete": removed,
          },
        }),
      );
      const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
      await selfAssessment(api);
      await user().press(await screen.findByTestId("self-assessment-records-toggle"));
      await user().press(screen.getByRole("button", { name: "Delete all records for 2026/27" }));
      expect(removed).not.toHaveBeenCalled();
      const buttons = alert.mock.calls[0]?.[2] ?? [];
      await act(async () => {
        await buttons.find((b) => b.text === "Delete records")?.onPress?.();
      });
      await settle();
      expect(removed).toHaveBeenCalledTimes(1);
      expect(screen.getByText("Records for 2026/27 deleted")).toBeOnTheScreen();
      expect(screen.queryByTestId("self-assessment-delete-year")).toBeNull();
    });

    describe("figures to check", () => {
      const MORTGAGE = "00000000-0000-4000-8000-0000000000c1";
      const mortgage = {
        id: MORTGAGE,
        name: "Flat mortgage",
        type: "Mortgage",
        accountSubtype: "btl_mortgage",
        balance: 120_000,
        interestRate: 5,
        updatedAt: "2026-10-01T09:00:00.000Z",
      };
      // £120,000 owed in every month of 2026/27, April 2026 to March 2027.
      const months = Array.from({ length: 12 }, (_, i) => ({
        id: i + 1,
        accountId: MORTGAGE,
        year: i < 9 ? 2026 : 2027,
        month: ((i + 3) % 12) + 1,
        value: -120_000,
      }));
      const routes = (overrides: Record<string, FakeRoute> = {}) =>
        routesFor({
          accounts: [mortgage],
          overrides: { "GET /account-details": () => months, ...overrides },
        });

      it("adds a mortgage's interest as a record linked to it", async () => {
        const api = fakeApi(
          routes({
            "POST /tax-records": (body) =>
              taxRecord({ id: IDS.interest, ...CreateTaxRecordRequest.parse(body) }),
          }),
        );
        await selfAssessment(api);
        // By hand: £120,000 x 5% = £6,000 for the whole year.
        expect(
          await screen.findByLabelText("Estimated mortgage interest for 2026/27: £6,000.00"),
        ).toBeOnTheScreen();
        await user().press(screen.getByTestId(`self-assessment-figures-${MORTGAGE}-add`));
        await settle();
        expect(api.calls.find((c) => c.method === "POST")?.body).toMatchObject({
          source: "rental",
          type: "expense",
          category: "mortgage_interest",
          amount: 6000,
          frequency: "annual",
          accountId: MORTGAGE,
        });
        expect(screen.queryByTestId(`self-assessment-figures-${MORTGAGE}-add`)).toBeNull();
      });

      it("saves rate dates on the mortgage at the version read", async () => {
        const api = fakeApi(routes({ [`PATCH /accounts/${MORTGAGE}`]: () => mortgage }));
        await selfAssessment(api);
        await user().press(
          await screen.findByTestId(`self-assessment-figures-${MORTGAGE}-rate-dates`),
        );
        await user().type(await screen.findByTestId("rate-dates-rate-1"), "3");
        for (const [id, text] of [
          ["from-1-day", "1"],
          ["from-1-month", "4"],
          ["from-1-year", "2026"],
          ["until-1-day", "31"],
          ["until-1-month", "3"],
          ["until-1-year", "2027"],
        ] as const) {
          await user().type(screen.getByTestId(`rate-dates-${id}`), text);
        }
        await user().press(screen.getByTestId("rate-dates-save"));
        await settle();
        const sent = api.calls.find((c) => c.method === "PATCH");
        expect(sent?.ifMatch).toBe('"2026-10-01T09:00:00.000Z"');
        expect(sent?.body).toEqual({
          ratePeriods: [{ startDate: "2026-04-01", endDate: "2027-03-31", ratePct: 3 }],
        });
        expect(screen.queryByTestId("rate-dates-sheet")).toBeNull();
        expect(screen.getByText("Rate dates saved")).toBeOnTheScreen();
      });

      it("shows the rates saved elsewhere after a clash, and saves against those", async () => {
        const elsewhere = {
          ...mortgage,
          updatedAt: "2026-11-01T09:00:00.000Z",
          ratePeriods: [{ startDate: "2026-04-01", endDate: "2027-03-31", ratePct: 4 }],
        };
        let saved: typeof mortgage = mortgage;
        const api = fakeApi(
          routes({
            "GET /accounts": () => [saved],
            [`PATCH /accounts/${MORTGAGE}`]: () => {
              if (saved === mortgage) {
                saved = elsewhere;
                return fail("client", 412);
              }
              return elsewhere;
            },
          }),
        );
        const { setOffline } = await selfAssessment(api);
        await user().press(
          await screen.findByTestId(`self-assessment-figures-${MORTGAGE}-rate-dates`),
        );
        await user().type(await screen.findByTestId("rate-dates-rate-1"), "3");
        await setOffline(true);
        await settle();
        expect(screen.getByTestId("rate-dates-offline")).toBeOnTheScreen();
        await setOffline(false);
        await settle();
        expect(screen.getByTestId("rate-dates-rate-1")).toHaveDisplayValue("3");
        await user().press(screen.getByTestId("rate-dates-remove-1"));
        await user().press(screen.getByTestId("rate-dates-save"));
        await settle();
        expect(screen.getByTestId("rate-dates-error")).toBeOnTheScreen();
        expect(screen.getByTestId("rate-dates-rate-1")).toHaveDisplayValue("4");
        await user().press(screen.getByTestId("rate-dates-save"));
        await settle();
        const sent = api.calls.filter((c) => c.method === "PATCH");
        expect(sent.map((c) => c.ifMatch)).toEqual([
          '"2026-10-01T09:00:00.000Z"',
          '"2026-11-01T09:00:00.000Z"',
        ]);
        expect(sent[1]?.body).toEqual({ ratePeriods: elsewhere.ratePeriods });
      });

      it("says the months could not be read, and the bill still shows", async () => {
        await selfAssessment(
          fakeApi(routes({ "GET /account-details": () => fail("unavailable", 503) })),
        );
        await screen.findByTestId("self-assessment-hero");
        await act(async () => jest.advanceTimersByTimeAsync(10_000));
        expect(screen.getByTestId("self-assessment-figures-load-error")).toBeOnTheScreen();
        expect(screen.getByLabelText(TRADING_HERO)).toBeOnTheScreen();
      });

      it("does not read the months when no account could have a figure", async () => {
        const api = fakeApi(routesFor());
        await selfAssessment(api);
        await screen.findByTestId("self-assessment-hero");
        expect(api.calls.map((c) => c.path)).not.toContain("/account-details");
      });
    });

    it("shows the years side by side once opened", async () => {
      const earlier = taxRecord({ id: IDS.expense, name: "Teaching", date: "2025-05-01" });
      await selfAssessment(
        fakeApi(routesFor({ records: [{ ...earlier, endDate: "2026-03-31" }, ...TRADING] })),
      );
      await user().press(await screen.findByTestId("self-assessment-year-by-year-toggle"));
      expect(screen.getByTestId("year-by-year-seIncomeGross")).toHaveAccessibleName(
        /2026\/27, £24,000/,
      );
    });

    describe("receipts", () => {
      const withReceipt = taxRecord({
        id: IDS.trading,
        name: "Design work",
        amount: 2000,
        hasReceipt: true,
        receiptFilename: "invoice.pdf",
        receiptMimeType: "application/pdf",
        updatedAt: "2026-10-01T09:00:00.000Z",
      });
      const READY_FILE = {
        uri: "file:///cache/1.jpg",
        name: "till.jpg",
        mimeType: "image/jpeg",
      } as const;
      const device = (over: Partial<ReceiptDevice> = {}): ReceiptDevice => ({
        uploadApi: fakeApi({}).client,
        bytesOf: jest.fn(async () => new Blob(["x"])),
        pick: jest.fn(async () => ({
          kind: "picked" as const,
          file: {
            uri: "file:///p.jpg",
            name: "till.jpg",
            mimeType: "image/jpeg",
            size: 1,
            source: "photos" as const,
          },
        })),
        prepare: jest.fn(async () => ({ kind: "ready" as const, file: READY_FILE })),
        download: jest.fn(async () => ({
          kind: "ready" as const,
          uri: "file:///cache/receipts/receipt-1.pdf",
        })),
        discard: jest.fn(async () => undefined),
        discardChosen: jest.fn(async () => undefined),
        open: jest.fn(async () => "shared" as const),
        ...over,
      });

      it.each<[string, ReadonlyArray<string> | null, boolean]>([
        [
          "offers to fill in an expense from its receipt while the flag is on",
          ["selfAssessment", "receiptReading"],
          true,
        ],
        ["does not while the flag is off", ["selfAssessment"], false],
        ["does not while the flags are not known", null, false],
      ])("%s", async (_what, features, offered) => {
        const api = fakeApi(
          routesFor({
            overrides: {
              "GET /tax-records": () => [],
              "GET /features": () => (features ? { features } : fail("unavailable")),
              "GET /receipt-reading/status": () => ({ enabled: true, optedIn: true }),
            },
          }),
        );
        await selfAssessment(api, { receipts: device() });
        await screen.findByTestId("self-assessment-empty");
        await user().press(screen.getByRole("button", { name: "Add income or expense" }));
        await user().press(screen.getByRole("button", { name: "Expense" }));
        await user().press(await screen.findByTestId("tax-record-form-receipt-add"));
        await chooseReceiptSource(user(), "photos");
        await settle();
        expect(screen.getByText("till.jpg")).toBeOnTheScreen();
        expect(screen.queryByTestId("receipt-reader-fill") !== null).toBe(offered);
      });

      it("views the stored receipt in the app (no website link), and deletes its file on close", async () => {
        const receipts = device();
        const api = fakeApi(routesFor({ records: [withReceipt] }));
        await selfAssessment(api, { receipts });
        await openTradingRecord();
        expect(screen.queryByText("View receipt on the website")).toBeNull();
        expect(screen.getByText("invoice.pdf")).toBeOnTheScreen();
        await user().press(screen.getByTestId("tax-record-form-receipt-view"));
        await settle();
        expect(receipts.download).toHaveBeenCalledWith(
          `/tax-records/${IDS.trading}/receipt`,
          "application/pdf",
        );
        expect(await screen.findByText("Receipt for Design work")).toBeOnTheScreen();
        expect(screen.getByText("PDF document")).toBeOnTheScreen();
        await user().press(screen.getByTestId("tax-receipt-viewer-open"));
        await settle();
        expect(receipts.open).toHaveBeenCalledWith(
          "file:///cache/receipts/receipt-1.pdf",
          "application/pdf",
        );
        await user().press(screen.getByTestId("tax-receipt-viewer-close"));
        await settle();
        expect(receipts.discard).toHaveBeenCalledWith("file:///cache/receipts/receipt-1.pdf");
      });

      it("Remove receipt sends receiptData: null in the record's PATCH", async () => {
        const patch = jest.fn(() => ({
          ...withReceipt,
          hasReceipt: false,
          updatedAt: "2026-11-20T12:05:00.000Z",
        }));
        const api = fakeApi(
          routesFor({
            records: [withReceipt],
            overrides: { [`PATCH /tax-records/${IDS.trading}`]: patch },
          }),
        );
        await selfAssessment(api, { receipts: device() });
        await openTradingRecord();
        await user().press(screen.getByTestId("tax-record-form-receipt-remove"));
        await user().press(screen.getByTestId("tax-record-form-save"));
        await settle();
        const sent = api.calls.filter((c) => c.method === "PATCH");
        expect(sent).toHaveLength(1);
        expect(sent[0]?.body).toMatchObject({ receiptData: null });
      });

      it("a failed upload keeps the saved record: the sheet closes and the page says why in web's words", async () => {
        const uploadApi = fakeApi({
          [`PUT /tax-records/${IDS.trading}/receipt`]: () =>
            fail("client", 409, "receipt_allowance_full"),
        });
        const api = fakeApi(
          routesFor({
            records: [withReceipt],
            overrides: {
              [`PATCH /tax-records/${IDS.trading}`]: () => ({
                ...withReceipt,
                updatedAt: "2026-11-20T12:05:00.000Z",
              }),
            },
          }),
        );
        await selfAssessment(api, { receipts: device({ uploadApi: uploadApi.client }) });
        await openTradingRecord();
        await user().press(screen.getByTestId("tax-record-form-receipt-replace"));
        await chooseReceiptSource(user(), "photos");
        expect(await screen.findByText("till.jpg")).toBeOnTheScreen();
        await user().press(screen.getByTestId("tax-record-form-save"));
        await settle();
        expect(uploadApi.calls).toHaveLength(1);
        // The PUT carries the version the PATCH answered with.
        expect(uploadApi.calls[0]?.ifMatch).toBe('"2026-11-20T12:05:00.000Z"');
        expect(screen.queryByTestId("tax-record-sheet")).toBeNull();
        expect(screen.getByTestId("self-assessment-receipt-notice")).toHaveTextContent(
          "We saved the record but not the receipt, because this file would take you past your receipt space. Remove a receipt you no longer need, then try again.",
        );
      });

      it.each([
        [
          "a failed upload",
          () => fail("client", 409, "receipt_allowance_full"),
          "We saved the record but not the receipt, because this file would take you past your receipt space. Remove a receipt you no longer need, then try again.",
        ],
        [
          "a change made meanwhile",
          () => fail("client", 412),
          "We saved the record, but it changed while its receipt was on the way. Open it to check whether the receipt is there.",
        ],
        [
          "the Plus note",
          () => fail("client", 403, "plus_required"),
          "We saved the record without the receipt. You have attached 20 receipts this tax year, the most on the free plan. Flump Plus has no limit.",
        ],
      ])(
        "after %s the notice is announced to a screen reader and the page scrolls up to it",
        async (_name, answer, words) => {
          const announce = jest
            .spyOn(AccessibilityInfo, "announceForAccessibility")
            .mockImplementation(() => {});
          const scrollTo = jest
            .spyOn(ScrollView.prototype, "scrollTo")
            .mockImplementation(() => {});
          const uploadApi = fakeApi({ [`PUT /tax-records/${IDS.trading}/receipt`]: answer });
          const api = fakeApi(
            routesFor({
              records: [withReceipt],
              overrides: {
                [`PATCH /tax-records/${IDS.trading}`]: () => ({
                  ...withReceipt,
                  updatedAt: "2026-11-20T12:05:00.000Z",
                }),
              },
            }),
          );
          await selfAssessment(api, { receipts: device({ uploadApi: uploadApi.client }) });
          await openTradingRecord();
          await user().press(screen.getByTestId("tax-record-form-receipt-replace"));
          await chooseReceiptSource(user(), "photos");
          expect(await screen.findByText("till.jpg")).toBeOnTheScreen();
          announce.mockClear();
          scrollTo.mockClear();
          await user().press(screen.getByTestId("tax-record-form-save"));
          await settle();
          expect(screen.getByTestId("self-assessment-receipt-notice")).toHaveTextContent(words);
          expect(announce.mock.calls.filter(([said]) => said === words)).toHaveLength(1);
          expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: false });
        },
      );

      it("a receipt that saves leaves no notice to announce", async () => {
        const announce = jest
          .spyOn(AccessibilityInfo, "announceForAccessibility")
          .mockImplementation(() => {});
        announce.mockClear();
        const uploadApi = fakeApi({
          [`PUT /tax-records/${IDS.trading}/receipt`]: () => ({
            ...withReceipt,
            updatedAt: "2026-11-20T12:06:00.000Z",
          }),
        });
        const api = fakeApi(
          routesFor({
            records: [withReceipt],
            overrides: {
              [`PATCH /tax-records/${IDS.trading}`]: () => ({
                ...withReceipt,
                updatedAt: "2026-11-20T12:05:00.000Z",
              }),
            },
          }),
        );
        await selfAssessment(api, { receipts: device({ uploadApi: uploadApi.client }) });
        await openTradingRecord();
        await user().press(screen.getByTestId("tax-record-form-receipt-replace"));
        await chooseReceiptSource(user(), "photos");
        expect(await screen.findByText("till.jpg")).toBeOnTheScreen();
        await user().press(screen.getByTestId("tax-record-form-save"));
        await settle();
        expect(uploadApi.calls).toHaveLength(1);
        expect(screen.queryByTestId("self-assessment-receipt-notice")).toBeNull();
        // Only the saved toast speaks: no receipt notice.
        expect(announce.mock.calls).toEqual([["Saved"]]);
      });

      it("removes the chosen file and the picker's copy once the upload ends, and again when the sheet closes", async () => {
        const uploadApi = fakeApi({
          [`PUT /tax-records/${IDS.trading}/receipt`]: () => fail("client", 500, "internal_error"),
        });
        const receipts = device({ uploadApi: uploadApi.client });
        const api = fakeApi(
          routesFor({
            records: [withReceipt],
            overrides: {
              [`PATCH /tax-records/${IDS.trading}`]: () => ({
                ...withReceipt,
                updatedAt: "2026-11-20T12:05:00.000Z",
              }),
            },
          }),
        );
        await selfAssessment(api, { receipts });
        await openTradingRecord();
        await user().press(screen.getByTestId("tax-record-form-receipt-replace"));
        await chooseReceiptSource(user(), "photos");
        expect(await screen.findByText("till.jpg")).toBeOnTheScreen();
        expect(receipts.discardChosen).not.toHaveBeenCalled();
        await user().press(screen.getByTestId("tax-record-form-save"));
        await settle();
        expect(screen.queryByTestId("tax-record-sheet")).toBeNull();
        expect(receipts.discardChosen).toHaveBeenCalledWith(READY_FILE);
      });

      it("keeps the chosen file until its bytes are read, though the record has a new version", async () => {
        const order: Array<string> = [];
        let read: (() => void) | undefined;
        const uploadApi = fakeApi({
          [`PUT /tax-records/${IDS.trading}/receipt`]: () => withReceipt,
        });
        const receipts = device({
          uploadApi: uploadApi.client,
          bytesOf: jest.fn(async () => {
            await new Promise<void>((resolve) => {
              read = resolve;
            });
            order.push("read");
            return new Blob(["x"]);
          }),
          discardChosen: jest.fn(async () => {
            order.push("let go");
          }),
        });
        const saved = { ...withReceipt, updatedAt: "2026-11-20T12:05:00.000Z" };
        const api = fakeApi(
          routesFor({
            records: [withReceipt],
            overrides: { [`PATCH /tax-records/${IDS.trading}`]: () => saved },
          }),
        );
        await selfAssessment(api, { receipts });
        await openTradingRecord();
        await user().press(screen.getByTestId("tax-record-form-receipt-replace"));
        await chooseReceiptSource(user(), "photos");
        await screen.findByText("till.jpg");
        await user().press(screen.getByTestId("tax-record-form-save"));
        await settle();
        read?.();
        await settle();
        expect(screen.queryByTestId("tax-record-sheet")).toBeNull();
        expect(order[0]).toBe("read");
      });

      it("removes the chosen file when the sheet is cancelled without saving", async () => {
        const receipts = device();
        const api = fakeApi(routesFor({ records: [withReceipt] }));
        await selfAssessment(api, { receipts });
        await openTradingRecord();
        await user().press(screen.getByTestId("tax-record-form-receipt-replace"));
        await chooseReceiptSource(user(), "photos");
        expect(await screen.findByText("till.jpg")).toBeOnTheScreen();
        await user().press(screen.getByTestId("tax-record-form-cancel"));
        await settle();
        expect(screen.queryByTestId("tax-record-sheet")).toBeNull();
        expect(receipts.discardChosen).toHaveBeenCalledTimes(1);
        expect(receipts.discardChosen).toHaveBeenCalledWith(READY_FILE);
      });
    });

    it("a 412 reads the list again, keeps the conflict words and starts from the fresh record", async () => {
      let current = taxRecord({ id: IDS.trading, name: "Design work", amount: 2000 });
      const api = fakeApi(
        routesFor({
          overrides: {
            "GET /tax-records": () => [current],
            [`PATCH /tax-records/${IDS.trading}`]: () => {
              current = {
                ...current,
                name: "Design work (edited)",
                updatedAt: "2026-11-20T12:00:00.000Z",
              };
              return fail("client", 412, "precondition_failed");
            },
          },
        }),
      );
      await selfAssessment(api);
      await screen.findByLabelText(TRADING_HERO);
      await user().press(screen.getByTestId("self-assessment-records-toggle"));
      await user().press(
        screen.getByTestId(`self-assessment-records-self-employed-list-${IDS.trading}`),
      );
      await user().clear(screen.getByTestId("tax-record-form-amount"));
      await user().type(screen.getByTestId("tax-record-form-amount"), "2500");
      await user().press(screen.getByTestId("tax-record-form-save"));
      await settle();
      expect(
        screen.getByText(
          "We did not save this because it was changed somewhere else. The latest version is now loaded. Check it and save again.",
        ),
      ).toBeOnTheScreen();
      expect(screen.getByTestId("tax-record-form-name").props.value).toBe("Design work (edited)");
    });

    it("a failed add tried again with the same record keeps its key; a changed record gets a new one", async () => {
      let answer: "fail" | "save" = "fail";
      const post = jest.fn((body: unknown) => {
        if (answer === "fail") {
          return fail("unavailable");
        }
        return taxRecord({ id: IDS.trading, ...CreateTaxRecordRequest.parse(body) });
      });
      const api = fakeApi(routesFor({ records: [], overrides: { "POST /tax-records": post } }));
      await selfAssessment(api);
      await screen.findByTestId("self-assessment-empty");
      await user().press(screen.getByRole("button", { name: "Add income or expense" }));
      await user().press(screen.getByRole("button", { name: "Self-employed income" }));
      await user().type(await screen.findByTestId("tax-record-form-name"), "Design work");
      await user().type(screen.getByTestId("tax-record-form-amount"), "2000");
      await user().press(screen.getByTestId("tax-record-form-save"));
      await settle();
      expect(
        screen.getByText("We could not add that record. Nothing has changed. Try again."),
      ).toBeOnTheScreen();
      // The same record again: the same key, so an add that landed is not made twice.
      await user().press(screen.getByTestId("tax-record-form-save"));
      await settle();
      // A changed record: a new add, with a new key.
      answer = "save";
      await user().clear(screen.getByTestId("tax-record-form-amount"));
      await user().type(screen.getByTestId("tax-record-form-amount"), "2100");
      await user().press(screen.getByTestId("tax-record-form-save"));
      await settle();
      const keys = api.calls.filter((c) => c.method === "POST").map((c) => c.idempotencyKey);
      expect(keys).toHaveLength(3);
      expect(keys[0]).toEqual(expect.any(String));
      expect(keys[1]).toBe(keys[0]);
      expect(keys[2]).toEqual(expect.any(String));
      expect(keys[2]).not.toBe(keys[0]);
    });

    it("a failed add reads the list again, so an add that landed shows; its retry does not double it", async () => {
      let records: Array<TaxRecordDto> = [];
      // The POST lands on the server, but its answer is lost on the way back.
      const post = jest.fn((body: unknown) => {
        const saved = taxRecord({ id: IDS.trading, ...CreateTaxRecordRequest.parse(body) });
        const landed = records.length > 0;
        records = [saved];
        return landed ? saved : fail("unavailable");
      });
      const api = fakeApi(
        routesFor({
          overrides: { "GET /tax-records": () => records, "POST /tax-records": post },
        }),
      );
      await selfAssessment(api);
      await screen.findByTestId("self-assessment-empty");
      const reads = () => api.calls.filter((c) => c.method === "GET" && c.path === "/tax-records");
      const readsBefore = reads().length;
      await user().press(screen.getByRole("button", { name: "Add income or expense" }));
      await user().press(screen.getByRole("button", { name: "Self-employed income" }));
      await user().type(await screen.findByTestId("tax-record-form-name"), "Design work");
      await user().type(screen.getByTestId("tax-record-form-amount"), "2000");
      await user().press(screen.getByTestId("tax-record-form-save"));
      await settle();
      expect(reads().length).toBeGreaterThan(readsBefore);
      // The page behind the sheet now has the record that landed: £2,712, as TRADING_HERO.
      expect(await screen.findByLabelText(TRADING_HERO)).toBeOnTheScreen();
      // Tried again (same key, the server answers with the same record): still one record.
      await user().press(screen.getByTestId("tax-record-form-save"));
      await settle();
      expect(screen.getByText("Saved")).toBeOnTheScreen();
      await user().press(screen.getByTestId("self-assessment-records-toggle"));
      expect(
        screen.getAllByTestId(`self-assessment-records-self-employed-list-${IDS.trading}`),
      ).toHaveLength(1);
    });

    it("a 412 that finds the record deleted elsewhere closes the sheet and says so", async () => {
      let records: Array<TaxRecordDto> = [...TRADING];
      const api = fakeApi(
        routesFor({
          overrides: {
            "GET /tax-records": () => records,
            [`PATCH /tax-records/${IDS.trading}`]: () => {
              records = [];
              return fail("client", 412, "precondition_failed");
            },
          },
        }),
      );
      await selfAssessment(api);
      await screen.findByLabelText(TRADING_HERO);
      await user().press(screen.getByTestId("self-assessment-records-toggle"));
      await user().press(
        screen.getByTestId(`self-assessment-records-self-employed-list-${IDS.trading}`),
      );
      await user().clear(screen.getByTestId("tax-record-form-amount"));
      await user().type(screen.getByTestId("tax-record-form-amount"), "2500");
      await user().press(screen.getByTestId("tax-record-form-save"));
      await settle();
      expect(screen.queryByTestId("tax-record-sheet")).toBeNull();
      expect(screen.getByTestId("self-assessment-toast")).toHaveTextContent(
        "This record was deleted on another device.",
      );
      expect(await screen.findByTestId("self-assessment-empty")).toBeOnTheScreen();
      // The sheet state went with it: adding opens a fresh add sheet, not the deleted record.
      await user().press(screen.getByRole("button", { name: "Add income or expense" }));
      await user().press(screen.getByRole("button", { name: "Self-employed income" }));
      expect(
        await screen.findByRole("header", { name: /^Add (income|expense)$/ }),
      ).toBeOnTheScreen();
      expect(screen.getByTestId("tax-record-form-name").props.value).toBe("");
    });

    it("deletes through the confirmation in web's words", async () => {
      const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
      let records = [...TRADING];
      const api = fakeApi(
        routesFor({
          overrides: {
            "GET /tax-records": () => records,
            [`DELETE /tax-records/${IDS.trading}`]: () => {
              records = [];
              return { success: true };
            },
          },
        }),
      );
      await selfAssessment(api);
      await screen.findByLabelText(TRADING_HERO);
      await user().press(screen.getByTestId("self-assessment-records-toggle"));
      await user().press(
        screen.getByTestId(`self-assessment-records-self-employed-list-${IDS.trading}`),
      );
      await user().press(screen.getByTestId("tax-record-form-delete"));
      expect(alert).toHaveBeenCalledWith(
        "Delete Design work?",
        "It will no longer count towards your estimate. This cannot be undone.",
        expect.any(Array),
        expect.any(Object),
      );
      expect(api.calls.some((c) => c.method === "DELETE")).toBe(false);
      const buttons = alert.mock.calls.at(-1)?.[2] ?? [];
      await act(async () => {
        await buttons.find((b) => b.text === "Delete record")?.onPress?.();
      });
      await settle();
      expect(api.calls.filter((c) => c.method === "DELETE").map((c) => c.path)).toEqual([
        `/tax-records/${IDS.trading}`,
      ]);
      expect(await screen.findByTestId("self-assessment-empty")).toBeOnTheScreen();
    });

    it("an open sheet keeps what was typed when offline; Save sends nothing offline and uses the original idempotency key back online", async () => {
      jest
        .spyOn(Crypto, "randomUUID")
        .mockReturnValueOnce("00000000-0000-4000-8000-000000000718")
        .mockReturnValueOnce("00000000-0000-4000-8000-000000000719");
      let records: Array<TaxRecordDto> = [];
      const post = jest.fn((body: unknown) => {
        const saved = taxRecord({ id: IDS.trading, ...CreateTaxRecordRequest.parse(body) });
        records = [saved];
        return saved;
      });
      const api = fakeApi(
        routesFor({
          overrides: { "GET /tax-records": () => records, "POST /tax-records": post },
        }),
      );
      const { setOffline } = await selfAssessment(api);
      await screen.findByTestId("self-assessment-empty");
      await user().press(screen.getByRole("button", { name: "Add income or expense" }));
      await user().press(screen.getByRole("button", { name: "Self-employed income" }));
      await user().type(await screen.findByTestId("tax-record-form-name"), "Design work");
      await user().type(screen.getByTestId("tax-record-form-amount"), "2000");

      await setOffline(true);
      await settle();
      expect(screen.getByTestId("tax-record-sheet")).toBeOnTheScreen();
      expect(screen.queryByText(OFFLINE_HEADING)).toBeNull();
      expect(screen.getByTestId("tax-record-form-name").props.value).toBe("Design work");
      expect(screen.getByTestId("tax-record-form-amount").props.value).toBe("2,000");
      expect(screen.getByTestId("tax-record-form-offline")).toHaveTextContent(
        SAVE_NEEDS_CONNECTION,
      );
      expect(screen.getByTestId("tax-record-form-save").props.accessibilityState).toMatchObject({
        disabled: true,
      });
      await user().press(screen.getByTestId("tax-record-form-save"));
      await settle();
      expect(api.calls.filter((c) => c.method === "POST")).toHaveLength(0);

      await setOffline(false);
      await settle();
      expect(screen.queryByTestId("tax-record-form-offline")).toBeNull();
      expect(screen.getByTestId("tax-record-form-name").props.value).toBe("Design work");
      expect(screen.getByTestId("tax-record-form-amount").props.value).toBe("2,000");
      await user().press(screen.getByTestId("tax-record-form-save"));
      await settle();
      const sent = api.calls.filter((c) => c.method === "POST");
      expect(sent).toHaveLength(1);
      expect(sent[0]?.idempotencyKey).toBe("00000000-0000-4000-8000-000000000718");
      expect(screen.getByText("Saved")).toBeOnTheScreen();
    });

    it("a save that fails online, then offline, then tried again back online keeps its idempotency key", async () => {
      jest
        .spyOn(Crypto, "randomUUID")
        .mockReturnValueOnce("00000000-0000-4000-8000-000000000720")
        .mockReturnValueOnce("00000000-0000-4000-8000-000000000721");
      let records: Array<TaxRecordDto> = [];
      let answering = false;
      const post = jest.fn((body: unknown) => {
        if (!answering) {
          return fail("unavailable");
        }
        const saved = taxRecord({ id: IDS.trading, ...CreateTaxRecordRequest.parse(body) });
        records = [saved];
        return saved;
      });
      const api = fakeApi(
        routesFor({
          overrides: { "GET /tax-records": () => records, "POST /tax-records": post },
        }),
      );
      const { setOffline } = await selfAssessment(api);
      await screen.findByTestId("self-assessment-empty");
      await user().press(screen.getByRole("button", { name: "Add income or expense" }));
      await user().press(screen.getByRole("button", { name: "Self-employed income" }));
      await user().type(await screen.findByTestId("tax-record-form-name"), "Design work");
      await user().type(screen.getByTestId("tax-record-form-amount"), "2000");
      await user().press(screen.getByTestId("tax-record-form-save"));
      await settle();
      const posts = () => api.calls.filter((c) => c.method === "POST");
      expect(posts()).toHaveLength(1);

      await setOffline(true);
      await settle();
      expect(screen.getByTestId("tax-record-form-name").props.value).toBe("Design work");
      await user().press(screen.getByTestId("tax-record-form-save"));
      await settle();
      expect(posts()).toHaveLength(1);

      answering = true;
      await setOffline(false);
      await settle();
      await user().press(screen.getByTestId("tax-record-form-save"));
      await settle();
      expect(posts().map((c) => c.idempotencyKey)).toEqual([
        "00000000-0000-4000-8000-000000000720",
        "00000000-0000-4000-8000-000000000720",
      ]);
      expect(screen.getByText("Saved")).toBeOnTheScreen();
    });

    it("closing the open sheet while offline shows Offline, and going offline with no sheet open shows Offline", async () => {
      const { setOffline } = await selfAssessment(fakeApi(routesFor({ records: [] })));
      await screen.findByTestId("self-assessment-empty");
      await user().press(screen.getByRole("button", { name: "Add income or expense" }));
      await user().press(screen.getByRole("button", { name: "Self-employed income" }));
      expect(await screen.findByTestId("tax-record-sheet")).toBeOnTheScreen();
      await setOffline(true);
      await settle();
      expect(screen.getByTestId("tax-record-sheet")).toBeOnTheScreen();
      await user().press(screen.getByTestId("tax-record-form-cancel"));
      await settle();
      expect(screen.queryByTestId("tax-record-sheet")).toBeNull();
      expect(await screen.findByText(OFFLINE_HEADING)).toBeOnTheScreen();

      await setOffline(false);
      await screen.findByTestId("self-assessment-empty");
      await setOffline(true);
      await settle();
      expect(await screen.findByText(OFFLINE_HEADING)).toBeOnTheScreen();
    });
  });

  describe("on a tablet (tablet plan, piece 3)", () => {
    it("runs wide from 840: web's 1,200 column, the 720 column under it", async () => {
      await selfAssessment(fakeApi(routesFor()));
      expect(await screen.findByLabelText(TRADING_HERO)).toBeOnTheScreen();
      // 839: the 720 column in the middle, (839 - 720) / 2 rounded up = 60 either side.
      await layOutScreen("self-assessment", 839);
      expect(pageContentSide()).toBe(60);
      // 840: wide, the 40 gutter; 1376: (1376 - 1200) / 2 = 88 either side.
      await layOutScreen("self-assessment", 840);
      expect(pageContentSide()).toBe(40);
      await layOutScreen("self-assessment", 1376);
      expect(pageContentSide()).toBe(88);
    });

    it("the workings sheet keeps one column at any width, as web's dialog, and stays open as the tablet turns", async () => {
      await selfAssessment(fakeApi(routesFor()));
      expect(await screen.findByLabelText(TRADING_HERO)).toBeOnTheScreen();
      await user().press(screen.getByTestId("self-assessment-workings-open"));
      await layOutScreen("self-assessment", 1376);
      // The payment dates follow the workings in the sheet, one under the other.
      expect(
        screen.getByLabelText("Due 31 July 2028, £1,356, Second payment on account"),
      ).toBeOnTheScreen();
      expect(
        viewStyle(screen.getByTestId("payment-dates-deadlines").props.style).flexWrap,
      ).toBeUndefined();
      await layOutScreen("self-assessment", 839);
      expect(screen.getByTestId("self-assessment-workings-sheet")).toBeOnTheScreen();
    });

    it("Close and Android back shut the workings sheet, and editing pay closes it before the Pay tab opens", async () => {
      const { onOpenPay } = await selfAssessment(fakeApi(routesFor()));
      expect(await screen.findByLabelText(TRADING_HERO)).toBeOnTheScreen();
      await user().press(screen.getByTestId("self-assessment-workings-open"));
      await user().press(screen.getByRole("button", { name: "Close" }));
      expect(screen.queryByTestId("self-assessment-workings-sheet")).toBeNull();
      // Android back (and the iOS swipe down) asks the sheet to close.
      await user().press(screen.getByTestId("self-assessment-workings-open"));
      await fireEvent(screen.getByTestId("self-assessment-workings-sheet"), "requestClose");
      expect(screen.queryByTestId("self-assessment-workings-sheet")).toBeNull();
      await user().press(screen.getByTestId("self-assessment-workings-open"));
      await user().press(screen.getByTestId("tax-workings-edit-salary"));
      expect(screen.queryByTestId("self-assessment-workings-sheet")).toBeNull();
      expect(onOpenPay).toHaveBeenCalledTimes(1);
    });
  });
});

describe("SelfAssessment: the tax pot", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const POT = "00000000-0000-4000-8000-0000000000c1";
  const saver = {
    id: POT,
    name: "Savings pot",
    type: "Saving",
    balance: 1000,
    currency: "GBP",
  };
  const withFeatures = (features: Array<string>, over: Case = {}) =>
    fakeApi(
      routesFor({
        accounts: [saver],
        ...over,
        overrides: { "GET /features": () => ({ features }), ...over.overrides },
      }),
    );

  it("shows only with its rollout area on", async () => {
    await selfAssessment(withFeatures(["selfAssessment"]));
    await screen.findByTestId("self-assessment-hero");
    await settle();
    expect(screen.queryByTestId("tax-pot")).toBeNull();
  });

  it("stays away when the areas could not be read, never guessed on", async () => {
    await selfAssessment(
      withFeatures([], { overrides: { "GET /features": () => fail("unavailable") } }),
    );
    await screen.findByTestId("self-assessment-hero");
    await settle();
    expect(screen.queryByTestId("tax-pot")).toBeNull();
  });

  it("sets the saved account against the page's own estimate", async () => {
    await selfAssessment(
      withFeatures(["taxPot"], { profile: { ...SELF_EMPLOYED, taxPotAccountId: POT } }),
    );
    const bill = await screen.findByTestId("tax-pot-bills-row-2026/27");
    // 24,000 less the 1,000 trading allowance is 23,000, 10,430 over 12,570: 20% is 2,086 and
    // Class 4 at 6% is 625.80, so 2,711.80, shown 2,712. 1,000 is counted, 1,712 left.
    expect(bill).toHaveAccessibleName(/^2026\/27 estimated bill, £2,712, Due 31 January 2028\./);
    expect(bill).toHaveAccessibleName(
      /£1,000 counted from Savings pot\. £1,712 not yet in the pot/,
    );
  });

  it("brings the page's estimate notice with it when the year shown has no estimate", async () => {
    const records = [
      taxRecord({ id: IDS.trading, amount: 20_000, frequency: "one-off", date: "2025-05-01" }),
    ];
    await selfAssessment(withFeatures(["taxPot"], { records }));
    // 19,000 after the trading allowance: 6,430 at 20% and 6% is 1,671.80.
    expect(await screen.findByTestId("tax-pot-bills-row-2025/26")).toHaveAccessibleName(/£1,672/);
    expect(screen.queryByTestId("self-assessment-strip")).toBeNull();
    expect(screen.getByTestId("self-assessment-notice")).toBeOnTheScreen();
  });

  it("charts income by tax year once three years have records", async () => {
    const three = [
      sale(IDS.trading, "2024-05-01", 9000),
      sale(IDS.expense, "2025-05-01", 14_000),
      sale(IDS.rent, "2026-05-01", 12_500),
    ];
    await selfAssessment(fakeApi(routesFor({ records: three })));
    await screen.findByTestId("self-assessment-income-by-year");
    const page = JSON.stringify(screen.toJSON());
    expect(page.indexOf('"self-assessment-income-by-year"')).toBeLessThan(
      page.indexOf('"self-assessment-records"'),
    );
    await userEvent.setup().press(screen.getByText("Show data"));
    expect(screen.getByTestId("self-assessment-income-by-year-rows")).toHaveTextContent(
      /2024\/25.*£9,000.*2025\/26.*£14,000.*2026\/27, not over.*£12,500/,
    );
  });

  it("says in the notice which other year's rent is counted in full", async () => {
    const records = [
      taxRecord({ id: IDS.trading, amount: 20_000, frequency: "one-off", date: "2026-05-01" }),
      taxRecord({ id: IDS.expense, amount: 20_000, frequency: "one-off", date: "2025-05-01" }),
      taxRecord({
        id: IDS.rent,
        source: "rental",
        category: "rental_income",
        amount: 20_000,
        frequency: "one-off",
        date: "2025-05-01",
      }),
    ];
    await selfAssessment(withFeatures(["taxPot"], { records }));
    await screen.findByTestId("tax-pot-bills-row-2025/26");
    expect(screen.getByTestId("self-assessment-notice")).toHaveTextContent(
      /Rental records for the 2025 to 2026 tax year are counted in full\./,
    );
    expect(screen.getByTestId("self-assessment-share-accounts")).toBeOnTheScreen();
  });

  it("marks an account kept on this phone as not sent yet", async () => {
    const phone = memoryOutboxDevice([keptProfileEdit({ taxPotAccountId: POT })]);
    await selfAssessment(
      withFeatures(["taxPot"], {
        overrides: { "PATCH /user-profile": () => fail("unavailable") },
      }),
      { phone },
    );
    expect(await screen.findByTestId("tax-pot-not-sent")).toHaveTextContent(OFFLINE_EDITS.notSent);
  });

  it("saves the account chosen on the profile", async () => {
    const patch = jest.fn((body: unknown) => savedFrom(SELF_EMPLOYED, body));
    await selfAssessment(withFeatures(["taxPot"], { overrides: { "PATCH /user-profile": patch } }));
    await user().press(await screen.findByTestId("tax-pot-account"));
    await user().press(screen.getByTestId(`tax-pot-account-option-${POT}`));
    await user().press(screen.getByTestId("tax-pot-save"));
    expect(patch.mock.calls.map(([body]) => body)).toEqual([{ taxPotAccountId: POT }]);
  });

  it("saves the choice to include payments on account, and shows its figures", async () => {
    const patch = jest.fn((body: unknown) => savedFrom(SELF_EMPLOYED, body));
    await selfAssessment(withFeatures(["taxPot"], { overrides: { "PATCH /user-profile": patch } }));
    await user().press(await screen.findByTestId("tax-pot-covers-payments"));
    expect(patch.mock.calls.map(([body]) => body)).toEqual([{ taxPotPaymentsOnAccount: true }]);
    // The bill is 2,712, and half of it is 1,356: 4,068.
    expect(await screen.findByTestId("tax-pot-bills-row-2028-01-31")).toHaveAccessibleName(
      /^Payment due 31 January 2028, £4,068/,
    );
    expect(screen.getByTestId("tax-pot-covers-payments")).toBeChecked();
  });
});
