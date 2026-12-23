import { CreateTaxRecordRequest } from "@flump/api-contract";
import type { TaxRecordDto } from "@flump/api-contract";
import type { TaxSource } from "@flump/finance-engine/self-assessment";
import { act, render, screen, userEvent, within } from "@testing-library/react-native";
import * as Crypto from "expo-crypto";
import { AccessibilityInfo, Linking, ScrollView } from "react-native";
import { OFFLINE_HEADING } from "../../copy/auth";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import type { ReceiptDevice } from "../../data/receiptFiles";
import { NOW } from "../../features/check-in/checkInTestData";
import {
  EMPLOYED,
  IDS,
  SELF_EMPLOYED,
  SHARES_DIFFER,
  taxRecord,
  TRADING,
} from "../../features/tax/selfAssessmentTestData";
import type { profileWith } from "../../features/tax/selfAssessmentTestData";
import { ShellContext } from "../../navigation/shell";
import { pageContentSide } from "../../testing/pageSide";
import { layOutScreen } from "../../testing/pageWidth";
import { chooseReceiptSource } from "../../testing/receiptSource";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import type { SelfAssessmentLinks } from "../SelfAssessment/SelfAssessment";
import { SelfAssessmentSource } from "./SelfAssessmentSource";

const LINKS: SelfAssessmentLinks = {
  website: (route) => ({ url: `https://app.test.invalid${route}`, exact: true }),
  yearRoute: (year) => `/app/self-assessment?year=${year}`,
  sourceRoute: (source, year) => `/app/self-assessment/${source}?year=${year}`,
};

interface Case {
  profile?: ReturnType<typeof profileWith>;
  records?: ReadonlyArray<TaxRecordDto>;
  accounts?: ReadonlyArray<unknown>;
  overrides?: Record<string, FakeRoute>;
}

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

async function sourcePage(
  api: ReturnType<typeof fakeApi>,
  {
    source = "self-employed",
    yearParam = "2026-27",
    offline = false,
    receipts = null,
  }: {
    source?: TaxSource;
    yearParam?: string;
    offline?: boolean;
    receipts?: ReceiptDevice | null;
  } = {},
) {
  const props = {
    onOpenSource: jest.fn(),
    onOpenPay: jest.fn(),
    onOpenAccounts: jest.fn(),
    onOpenInvoicing: jest.fn(),
  };
  const queryClient = testQueryClient();
  const build = (isOffline: boolean) =>
    withApi(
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
          <SelfAssessmentSource
            source={source}
            yearParam={yearParam}
            onSignOut={jest.fn()}
            marketingOrigin="https://m.test.invalid"
            links={LINKS}
            now={NOW}
            {...props}
          />
        </ShellContext.Provider>
      </ThemeProvider>,
      api.client,
      queryClient,
      receipts,
    ).ui;
  const view = await render(build(offline));
  return {
    ...props,
    setOffline: (next: boolean) => view.rerender(build(next)),
  };
}

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

beforeAll(async () => {
  // The first render in a file loads the engine and React Native's components.
  await sourcePage(fakeApi(routesFor()));
  await screen.findByTestId("self-assessment-source-strip");
  await screen.unmount();
}, 30_000);

describe("SelfAssessmentSource", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("self-employed in 2026/27: income £24,000, No expenses recorded, the records open", async () => {
    const { onOpenInvoicing } = await sourcePage(fakeApi(routesFor()));
    // By hand: £2,000 a month from 6 April 2026 for 12 months is £24,000; no expense recorded.
    expect(await screen.findByLabelText("Income, £24,000, This tax year")).toBeOnTheScreen();
    expect(screen.getByText("No expenses recorded")).toBeOnTheScreen();
    expect(
      screen.getByText("Income and expenses from working for yourself, for one tax year."),
    ).toBeOnTheScreen();
    await user().press(screen.getByRole("link", { name: "Work log and invoicing" }));
    expect(onOpenInvoicing).toHaveBeenCalledTimes(1);
    // One record: the drawer starts open (web opens up to eight).
    const list = screen.getByTestId("self-assessment-source-list");
    expect(within(list).getByText("Design work")).toBeOnTheScreen();
    // The comparison is on the website, on this source's page and year.
    await user().press(screen.getByTestId("self-assessment-source-allowance"));
    expect(Linking.openURL).toHaveBeenCalledWith(
      "https://app.test.invalid/app/self-assessment/self-employed?year=2026-27",
    );
    // With an estimate, the page's one notice.
    expect(
      within(screen.getByTestId("self-assessment-source-notice")).getByText(
        /^Unverified estimate\. These tax figures have not yet been checked and signed off\./,
      ),
    ).toBeOnTheScreen();
  });

  it("rental, shares differ: the whole property's figures and web's notice with its link", async () => {
    await sourcePage(
      fakeApi(
        routesFor({
          profile: EMPLOYED,
          records: SHARES_DIFFER.records,
          accounts: SHARES_DIFFER.accounts,
        }),
      ),
      { source: "rental" },
    );
    // By hand, whole property: rent £1,500 + £1,000 a month x 12 = £30,000; interest £900 x 12 =
    // £10,800 (shares are applied in the estimate, not here).
    expect(
      await screen.findByLabelText("Income, £30,000, Whole property, this tax year"),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText("Expenses, £10,800, Whole property, this tax year"),
    ).toBeOnTheScreen();
    expect(
      within(screen.getByTestId("self-assessment-source-notice")).getByText(
        /Your rental properties have different shares\. Link each rental record to its property so the right share is used\./,
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("link", { name: "Work log and invoicing" })).toBeNull();
    await user().press(screen.getByTestId("self-assessment-source-share-link"));
    expect(Linking.openURL).toHaveBeenCalledWith(
      "https://app.test.invalid/app/self-assessment?year=2026-27",
    );
  });

  it("a year with no records: web's empty state, with Add income and Add expense", async () => {
    await sourcePage(fakeApi(routesFor({ records: [] })), { source: "savings" });
    expect(await screen.findByText("No records for 2026/27")).toBeOnTheScreen();
    expect(screen.queryByTestId("self-assessment-source-strip")).toBeNull();
    await user().press(screen.getByRole("button", { name: "Add expense" }));
    expect(await screen.findByTestId("tax-record-sheet")).toBeOnTheScreen();
    // The sheet starts on this page's source and an expense.
    expect(
      screen.getByRole("radio", { name: "Savings and dividends" }).props.accessibilityState,
    ).toMatchObject({ checked: true });
  });

  it("follows the link's year: 2027-28 opens on 2027/28", async () => {
    const next = taxRecord({ id: IDS.expense, name: "Teaching", date: "2027-05-01", amount: 50 });
    await sourcePage(fakeApi(routesFor({ records: [...TRADING, next] })), {
      yearParam: "2027-28",
    });
    // By hand, 2027/28 (the engine's twelve months April to March): Design work £2,000 x 12 =
    // £24,000, and Teaching £50 a month from May 2027 to March 2028, 11 payments, £550. £24,550.
    expect(await screen.findByLabelText("Income, £24,550, This tax year")).toBeOnTheScreen();
    expect(screen.getByRole("radio", { name: "2027/28" }).props.accessibilityState).toMatchObject({
      checked: true,
    });
  });

  it("a failed read: the error with Try again, never a figure", async () => {
    await sourcePage(
      fakeApi(routesFor({ overrides: { "GET /tax-records": () => fail("unavailable", 503) } })),
    );
    await act(async () => jest.advanceTimersByTimeAsync(5000));
    expect(await screen.findByTestId("self-assessment-source-error")).toBeOnTheScreen();
    expect(screen.queryByText(/£/)).toBeNull();
  });

  it("offline: the Offline screen and no read", async () => {
    const api = fakeApi(routesFor());
    await sourcePage(api, { offline: true });
    expect(await screen.findByText(OFFLINE_HEADING)).toBeOnTheScreen();
    expect(api.calls).toEqual([]);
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
    const { setOffline } = await sourcePage(api);
    expect(await screen.findByText("No records for 2026/27")).toBeOnTheScreen();
    await user().press(screen.getByRole("button", { name: "Add income" }));
    await user().type(await screen.findByTestId("tax-record-form-name"), "Design work");
    await user().type(screen.getByTestId("tax-record-form-amount"), "2000");

    await setOffline(true);
    await act(async () => jest.advanceTimersByTimeAsync(0));
    expect(screen.getByTestId("tax-record-sheet")).toBeOnTheScreen();
    expect(screen.queryByText(OFFLINE_HEADING)).toBeNull();
    expect(screen.getByTestId("tax-record-form-name").props.value).toBe("Design work");
    expect(screen.getByTestId("tax-record-form-amount").props.value).toBe("2,000");
    expect(screen.getByTestId("tax-record-form-offline")).toHaveTextContent(SAVE_NEEDS_CONNECTION);
    await user().press(screen.getByTestId("tax-record-form-save"));
    await act(async () => jest.advanceTimersByTimeAsync(0));
    expect(api.calls.filter((c) => c.method === "POST")).toHaveLength(0);

    await setOffline(false);
    await act(async () => jest.advanceTimersByTimeAsync(0));
    expect(screen.queryByTestId("tax-record-form-offline")).toBeNull();
    await user().press(screen.getByTestId("tax-record-form-save"));
    await act(async () => jest.advanceTimersByTimeAsync(0));
    const sent = api.calls.filter((c) => c.method === "POST");
    expect(sent).toHaveLength(1);
    expect(sent[0]?.idempotencyKey).toBe("00000000-0000-4000-8000-000000000718");
    expect(screen.getByText("Saved")).toBeOnTheScreen();
  });

  it("a receipt that does not save: the notice is announced, the page scrolls up to it, and the files go", async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});
    const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => {});
    const file = {
      uri: "file:///cache/ImageManipulator/1.jpg",
      sourceUri: "file:///cache/ImagePicker/1.heic",
      name: "till.jpg",
      mimeType: "image/jpeg",
    } as const;
    const uploadApi = fakeApi({
      [`PUT /tax-records/${IDS.trading}/receipt`]: () => fail("client", 403, "plus_required"),
    });
    const receipts: ReceiptDevice = {
      uploadApi: uploadApi.client,
      bytesOf: jest.fn(async () => new Blob(["x"])),
      pick: jest.fn(),
      prepare: jest.fn(),
      download: jest.fn(),
      discard: jest.fn(),
      discardChosen: jest.fn(async () => undefined),
      open: jest.fn(),
    };
    jest.mocked(receipts.pick).mockResolvedValue({
      kind: "picked",
      file: {
        uri: "file:///p.heic",
        name: null,
        mimeType: "image/heic",
        size: 1,
        source: "photos",
      },
    });
    jest.mocked(receipts.prepare).mockResolvedValue({ kind: "ready", file });
    const post = jest.fn((body: unknown) =>
      taxRecord({ id: IDS.trading, ...CreateTaxRecordRequest.parse(body) }),
    );
    const api = fakeApi(routesFor({ records: [], overrides: { "POST /tax-records": post } }));
    await sourcePage(api, { receipts });
    expect(await screen.findByText("No records for 2026/27")).toBeOnTheScreen();
    await user().press(screen.getByRole("button", { name: "Add income" }));
    await user().type(await screen.findByTestId("tax-record-form-name"), "Design work");
    await user().type(screen.getByTestId("tax-record-form-amount"), "2000");
    await user().press(screen.getByTestId("tax-record-form-receipt-add"));
    await chooseReceiptSource(user(), "photos");
    expect(await screen.findByText("till.jpg")).toBeOnTheScreen();
    announce.mockClear();
    scrollTo.mockClear();
    await user().press(screen.getByTestId("tax-record-form-save"));
    await act(async () => jest.advanceTimersByTimeAsync(0));
    const words =
      "We saved the record without the receipt. You have attached 20 receipts this tax year, the most on the free plan. Flump Plus has no limit.";
    expect(screen.getByTestId("self-assessment-source-receipt-notice")).toHaveTextContent(words);
    expect(announce.mock.calls.filter(([said]) => said === words)).toHaveLength(1);
    expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: false });
    expect(receipts.discardChosen).toHaveBeenCalledWith(file);
  });

  describe("on a tablet (tablet plan, piece 3)", () => {
    it("runs wide from 840: web's 1,200 column, the 720 column under it", async () => {
      await sourcePage(fakeApi(routesFor()));
      expect(await screen.findByLabelText("Income, £24,000, This tax year")).toBeOnTheScreen();
      // 839: the 720 column in the middle, (839 - 720) / 2 rounded up = 60 either side.
      await layOutScreen("self-assessment-source", 839);
      expect(pageContentSide()).toBe(60);
      // 840: wide, the 40 gutter; 1376: (1376 - 1200) / 2 = 88 either side.
      await layOutScreen("self-assessment-source", 840);
      expect(pageContentSide()).toBe(40);
      await layOutScreen("self-assessment-source", 1376);
      expect(pageContentSide()).toBe(88);
    });
  });
});
