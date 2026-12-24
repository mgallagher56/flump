import { BulkCreateTaxRecordsRequest, CreateTaxRecordRequest } from "@flump/api-contract";
import type { TaxRecordDto } from "@flump/api-contract";
import { RECORD_FORM } from "@flump/copy/selfAssessment";
import { COPY_TAX_YEAR, recordsCopied } from "@flump/copy/taxYearTools";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Alert } from "react-native";
import { DISCARD } from "../../copy/forms";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { NOW } from "../../features/check-in/checkInTestData";
import { IDS, SELF_EMPLOYED, taxRecord, TRADING } from "../../features/tax/selfAssessmentTestData";
import { ShellContext } from "../../navigation/shell";
import { onPlatform } from "../../testing/platformOs";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SelfAssessment } from "./SelfAssessment";

const FLAT_A = "00000000-0000-4000-8000-0000000000c1";
const FLAT_B = "00000000-0000-4000-8000-0000000000c2";
const mortgage = (id: string, name: string) => ({
  id,
  name,
  type: "Mortgage",
  accountSubtype: "btl_mortgage",
  balance: 120_000,
  interestRate: 5,
  updatedAt: "2026-10-01T09:00:00.000Z",
});
const monthsOf = (accountId: string) =>
  Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    accountId,
    year: i < 9 ? 2026 : 2027,
    month: ((i + 3) % 12) + 1,
    value: -120_000,
  }));

function flump(start: ReadonlyArray<TaxRecordDto>, overrides: Record<string, FakeRoute> = {}) {
  const server = { rows: [...start], losing: 0, refusing: false, listDown: false };
  const answered = new Map<string, TaxRecordDto | Array<TaxRecordDto>>();
  const once = (work: () => TaxRecordDto | Array<TaxRecordDto>) => {
    if (server.refusing) {
      return fail("unavailable", 503);
    }
    const key = String(api.calls.at(-1)?.idempotencyKey);
    if (!answered.has(key)) {
      answered.set(key, work());
    }
    if (server.losing > 0) {
      server.losing -= 1;
      return fail("unavailable", 504);
    }
    return answered.get(key);
  };
  const create = (record: CreateTaxRecordRequest) => {
    const n = String(server.rows.length + answered.size + 900).padStart(12, "0");
    const row = taxRecord({ ...record, id: `00000000-0000-4000-8000-${n}` });
    server.rows.push(row);
    return row;
  };
  const api: ReturnType<typeof fakeApi> = fakeApi({
    "GET /user-profile": () => SELF_EMPLOYED,
    "GET /accounts": () => [mortgage(FLAT_A, "Flat A"), mortgage(FLAT_B, "Flat B")],
    "GET /account-details": () => [...monthsOf(FLAT_A), ...monthsOf(FLAT_B)],
    "GET /tax-records": () => (server.listDown ? fail("unavailable", 503) : [...server.rows]),
    "POST /tax-records": (body) => once(() => create(CreateTaxRecordRequest.parse(body))),
    "POST /tax-records/bulk": (body) =>
      once(() => {
        const { records, capPreviousRecordIds = [] } = BulkCreateTaxRecordsRequest.parse(body);
        const ends = new Map(capPreviousRecordIds.map((c) => [c.id, c.endDate]));
        server.rows = server.rows.map((r) => ({ ...r, endDate: ends.get(r.id) ?? r.endDate }));
        return records.map(create);
      }),
    ...overrides,
  });
  return { api, server };
}

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));
const press = async (testID: string) => {
  await user().press(await screen.findByTestId(testID));
  await settle();
};
const listGivesUp = () => act(async () => jest.advanceTimersByTimeAsync(10_000));
const addOf = (id: string) => `self-assessment-figures-${id}-add`;

async function open(api: ReturnType<typeof fakeApi>) {
  const queryClient = testQueryClient();
  const build = (offline: boolean) =>
    withApi(
      <ThemeProvider scheme="light">
        <ShellContext.Provider
          value={{
            offline,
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
            onOpenSource={jest.fn()}
            onOpenPay={jest.fn()}
            onOpenAccounts={jest.fn()}
          />
        </ShellContext.Provider>
      </ThemeProvider>,
      api.client,
      queryClient,
    ).ui;
  const view = await render(build(false));
  return {
    startReading: () => queryClient.refetchQueries({ type: "active" }),
    readEverything: () =>
      act(async () => {
        await queryClient.refetchQueries({ type: "active" });
      }),
    setOffline: async (offline: boolean) => {
      await view.rerender(build(offline));
      await settle();
    },
  };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const LAST_YEAR = taxRecord({ id: IDS.trading, name: "Client", date: "2025-04-06" });
const openCopy = async () => {
  await user().press(await screen.findByRole("button", { name: "Add income or expense" }));
  await user().press(screen.getByRole("button", { name: "Copy from last year" }));
};

const added = (rows: ReadonlyArray<TaxRecordDto>, id: string) =>
  rows.filter((r) => r.accountId === id).length;

const typeRate = async (text: string) => {
  await user().clear(screen.getByTestId("rate-dates-rate-1"));
  await user().type(screen.getByTestId("rate-dates-rate-1"), text);
};

const deleteYear = async () => {
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  await press("self-assessment-records-toggle");
  await press("self-assessment-delete-year");
  await act(async () => {
    alert.mock.calls
      .at(-1)?.[2]
      ?.find((b) => b.text === "Delete records")
      ?.onPress?.();
  });
  await settle();
};

const endsIn = (body: unknown) => BulkCreateTaxRecordsRequest.parse(body).capPreviousRecordIds;

describe("a copy whose answer was lost", () => {
  it("adds nothing twice when Copy is pressed again", async () => {
    const { api, server } = flump([LAST_YEAR]);
    await open(api);
    await openCopy();
    server.losing = 1;
    server.listDown = true;
    await press("copy-tax-year-copy");
    await listGivesUp();
    expect(screen.getByTestId("copy-tax-year-error")).toBeOnTheScreen();
    server.listDown = false;
    await press("copy-tax-year-copy");
    expect(server.rows.map((r) => [r.name, r.date, r.endDate])).toEqual([
      ["Client", "2025-04-06", "2026-03-31"],
      ["Client", "2026-04-06", null],
    ]);
    expect(screen.getByText("1 record copied into 2026/27")).toBeOnTheScreen();
  });

  it("adds nothing twice when the sheet is closed and opened again first", async () => {
    const { api, server } = flump([LAST_YEAR]);
    const { readEverything } = await open(api);
    await openCopy();
    server.losing = 1;
    server.listDown = true;
    await press("copy-tax-year-copy");
    await listGivesUp();
    expect(screen.getByTestId("copy-tax-year-error")).toBeOnTheScreen();
    await press("copy-tax-year-cancel");
    server.listDown = false;
    await readEverything();
    await openCopy();
    await press("copy-tax-year-copy");
    expect(server.rows.map((r) => r.date)).toEqual(["2025-04-06", "2026-04-06"]);
    expect(screen.getByText("1 record copied into 2026/27")).toBeOnTheScreen();
  });

  it("knows the copy of a record that started part way through the year", async () => {
    const { api, server } = flump([{ ...LAST_YEAR, date: "2025-06-10" }]);
    const { readEverything } = await open(api);
    await openCopy();
    server.losing = 1;
    server.listDown = true;
    await press("copy-tax-year-copy");
    await listGivesUp();
    server.listDown = false;
    await readEverything();
    await press("copy-tax-year-copy");
    expect(server.rows.map((r) => [r.date, r.endDate])).toEqual([
      ["2025-06-10", "2026-03-31"],
      ["2026-04-06", null],
    ]);
    expect(screen.getByText("1 record copied into 2026/27")).toBeOnTheScreen();
  });

  it("copies again when the first copies were deleted on the website since", async () => {
    const { api, server } = flump([LAST_YEAR]);
    await open(api);
    await openCopy();
    server.losing = 1;
    server.listDown = true;
    await press("copy-tax-year-copy");
    await listGivesUp();
    server.listDown = false;
    server.rows = server.rows.filter((r) => r.id === IDS.trading);
    await press("copy-tax-year-copy");
    expect(server.rows.map((r) => r.date)).toEqual(["2025-04-06", "2026-04-06"]);
    expect(screen.getByText("1 record copied into 2026/27")).toBeOnTheScreen();
  });

  it("sends the choices as they are now when they changed before the retry", async () => {
    const { api } = flump([LAST_YEAR], {
      "POST /tax-records/bulk": () => fail("unavailable", 503),
    });
    await open(api);
    await openCopy();
    await press("copy-tax-year-copy");
    await press("copy-tax-year-end-earlier");
    await press("copy-tax-year-copy");
    const [first, second] = api.calls.filter((c) => c.method === "POST");
    expect(endsIn(first?.body)).toHaveLength(1);
    expect(endsIn(second?.body)).toEqual([]);
    expect(second?.idempotencyKey).not.toBe(first?.idempotencyKey);
  });
});

const SECOND = taxRecord({ id: IDS.expense, name: "Second", date: "2025-04-06" });
const copySheetOfTwo = async () => {
  const { api, server } = flump([LAST_YEAR, SECOND]);
  const { readEverything } = await open(api);
  await openCopy();
  return { api, server, readEverything };
};
const loseIt = async (server: ReturnType<typeof flump>["server"]) => {
  server.losing = 1;
  server.listDown = true;
  await press("copy-tax-year-copy");
  await listGivesUp();
  server.listDown = false;
};
const inNewYear = (rows: ReadonlyArray<TaxRecordDto>) =>
  rows.flatMap((r) => (r.date === "2026-04-06" ? [[r.name, r.amount]] : []));

describe("a copy that landed unseen, with something changed before the retry", () => {
  it.each([
    ["an amount changed", "copy-tax-year-change-5"],
    ["a record unticked", `copy-tax-year-tick-${IDS.expense}`],
  ])("sends nothing and says some are there: %s", async (_name, change) => {
    const { server } = await copySheetOfTwo();
    await loseIt(server);
    const landed = inNewYear(server.rows);
    expect(landed).toHaveLength(2);
    await press(change);
    await press("copy-tax-year-copy");
    expect(inNewYear(server.rows)).toEqual(landed);
    expect(screen.getByTestId("copy-tax-year-error")).toHaveTextContent(
      COPY_TAX_YEAR.alreadyCopied,
    );
  });

  it.each([
    ["amount", { amount: 77 }],
    ["category", { category: "other_income" }],
  ])("sends nothing when a copy's %s was changed on the website", async (_name, change) => {
    const { server } = await copySheetOfTwo();
    await loseIt(server);
    server.rows = server.rows.map((r) =>
      r.name === "Second" && r.date === "2026-04-06" ? { ...r, ...change } : r,
    );
    const landed = inNewYear(server.rows);
    await press("copy-tax-year-copy");
    expect(inNewYear(server.rows)).toEqual(landed);
    expect(screen.getByTestId("copy-tax-year-error")).toBeOnTheScreen();
  });

  it("adds only the one that was deleted on the website", async () => {
    const { server } = await copySheetOfTwo();
    await loseIt(server);
    server.rows = server.rows.filter((r) => r.name !== "Second" || r.date === "2025-04-06");
    await press("copy-tax-year-copy");
    expect(inNewYear(server.rows).map(([name]) => name)).toEqual(["Client", "Second"]);
  });

  it("ends the earlier records when that is ticked before the retry", async () => {
    const { server } = await copySheetOfTwo();
    await press("copy-tax-year-end-earlier");
    await loseIt(server);
    await press("copy-tax-year-end-earlier");
    await press("copy-tax-year-copy");
    expect(inNewYear(server.rows)).toHaveLength(2);
    expect(server.rows.slice(0, 2).map((r) => r.endDate)).toEqual(["2026-03-31", "2026-03-31"]);
    expect(screen.getByText("2 records copied into 2026/27")).toBeOnTheScreen();
  });

  it("says so when the earlier records ended and that is unticked before the retry", async () => {
    const { server } = await copySheetOfTwo();
    await loseIt(server);
    await press("copy-tax-year-end-earlier");
    await press("copy-tax-year-copy");
    expect(inNewYear(server.rows)).toHaveLength(2);
    expect(screen.getByTestId("copy-tax-year-error")).toHaveTextContent(
      COPY_TAX_YEAR.alreadyCopied,
    );
  });

  it("still says so when a retry in between failed too", async () => {
    const { server, readEverything } = await copySheetOfTwo();
    await loseIt(server);
    server.rows = server.rows.filter((r) => r.name !== "Second" || r.date === "2025-04-06");
    await readEverything();
    server.refusing = true;
    await press("copy-tax-year-copy");
    server.refusing = false;
    await press("copy-tax-year-end-earlier");
    await press("copy-tax-year-copy");
    expect(screen.getByTestId("copy-tax-year-error")).toHaveTextContent(
      COPY_TAX_YEAR.alreadyCopied,
    );
    expect(inNewYear(server.rows)).toHaveLength(1);
  });

  it("knows a copy to an earlier year that landed, and does not add it twice", async () => {
    const { api, server } = flump([
      taxRecord({ id: IDS.trading, name: "Rent", date: "2026-04-06" }),
    ]);
    const { readEverything } = await open(api);
    await openCopy();
    await press("copy-tax-year-from");
    await press("copy-tax-year-from-option-2026/27");
    await press("copy-tax-year-to");
    await press("copy-tax-year-to-option-2025/26");
    await loseIt(server);
    expect(server.rows).toHaveLength(2);
    await readEverything();
    await press("copy-tax-year-copy");
    expect(server.rows).toHaveLength(2);
    expect(server.rows[1]).toMatchObject({ date: "2025-04-06", endDate: "2026-03-31" });
    expect(screen.getByTestId("self-assessment-toast")).toHaveTextContent(
      recordsCopied(1, "2025/26"),
    );
  });

  it("does not say copied while the list cannot be read", async () => {
    const { server } = await copySheetOfTwo();
    await loseIt(server);
    server.rows = [LAST_YEAR, SECOND];
    server.listDown = true;
    await press("copy-tax-year-copy");
    await listGivesUp();
    await listGivesUp();
    expect(screen.getByTestId("copy-tax-year-error")).toBeOnTheScreen();
  });
});

const estimatesOf5900 = (rows: ReadonlyArray<TaxRecordDto>) =>
  rows.flatMap((r) => (r.date === "2026-04-06" && r.amount === 5900 ? [r.name] : []));

describe("a copy and a figure lost while the connection was down", () => {
  const LAST_ESTIMATE = taxRecord({
    id: IDS.interest,
    name: "Flat A interest (estimate)",
    source: "rental",
    type: "expense",
    category: "mortgage_interest",
    amount: 5900,
    date: "2025-04-06",
  });

  it.each(["figure", "copy"])("adds each once, the %s tried first", async (first) => {
    const { api, server } = flump([LAST_ESTIMATE]);
    await open(api);
    await screen.findByTestId(addOf(FLAT_A));
    server.listDown = true;
    server.refusing = true;
    await press(addOf(FLAT_A));
    server.refusing = false;
    server.losing = 1;
    await openCopy();
    await press("copy-tax-year-copy");
    await listGivesUp();
    server.listDown = false;
    if (first === "copy") {
      await press("copy-tax-year-copy");
      await press(addOf(FLAT_A));
    } else {
      await press("copy-tax-year-cancel");
      await press(addOf(FLAT_A));
      await openCopy();
      await press("copy-tax-year-copy");
    }
    expect(screen.queryByText(RECORD_FORM.alreadyAdded)).toBeNull();
    expect(screen.queryByTestId("copy-tax-year-error")).toBeNull();
    expect(estimatesOf5900(server.rows)).toEqual(["Flat A interest (estimate)"]);
    expect(server.rows.filter((r) => r.accountId === FLAT_A)).toHaveLength(1);
  });

  it("does not take a finished copy for the figure, when the list was unread after it", async () => {
    const { api, server } = flump([LAST_ESTIMATE]);
    const { readEverything } = await open(api);
    await screen.findByTestId(addOf(FLAT_A));
    server.listDown = true;
    server.refusing = true;
    await press(addOf(FLAT_A));
    server.refusing = false;
    await openCopy();
    await press("copy-tax-year-copy");
    await listGivesUp();
    expect(screen.queryByTestId("copy-tax-year-sheet")).toBeNull();
    server.listDown = false;
    await readEverything();
    await press(addOf(FLAT_A));
    expect(server.rows.filter((r) => r.accountId === FLAT_A)).toHaveLength(1);
    expect(estimatesOf5900(server.rows)).toEqual(["Flat A interest (estimate)"]);
  });

  it("does not take the figure that landed for a copy that did not", async () => {
    const { api, server } = flump([LAST_YEAR]);
    await open(api);
    await screen.findByTestId(addOf(FLAT_A));
    server.listDown = true;
    server.losing = 1;
    await press(addOf(FLAT_A));
    server.refusing = true;
    await openCopy();
    await press("copy-tax-year-copy");
    await listGivesUp();
    server.refusing = false;
    server.listDown = false;
    await press("copy-tax-year-copy");
    expect(screen.getByText("1 record copied into 2026/27")).toBeOnTheScreen();
    expect(server.rows.filter((r) => r.name === "Client")).toHaveLength(2);
  });
});

describe("a figure whose answer was lost", () => {
  it("is added once, though another figure was added in between", async () => {
    const { api, server } = flump(TRADING);
    await open(api);
    await screen.findByTestId(addOf(FLAT_A));
    server.losing = 2;
    server.listDown = true;
    await press(addOf(FLAT_A));
    await press(addOf(FLAT_B));
    server.listDown = false;
    await press(addOf(FLAT_A));
    expect(added(server.rows, FLAT_A)).toBe(1);
    expect(added(server.rows, FLAT_B)).toBe(1);
  });

  it("is added once, and still says it failed, after the connection drops and comes back", async () => {
    const { api, server } = flump(TRADING);
    const { setOffline } = await open(api);
    await screen.findByTestId(addOf(FLAT_A));
    server.losing = 1;
    server.listDown = true;
    await press(addOf(FLAT_A));
    await setOffline(true);
    await setOffline(false);
    expect(screen.getByTestId("self-assessment-figures-add-error")).toBeOnTheScreen();
    server.listDown = false;
    await press(addOf(FLAT_A));
    expect(added(server.rows, FLAT_A)).toBe(1);
  });

  it("is not added beside the first when it was worked out again since", async () => {
    let owed = -120_000;
    const { api, server } = flump(TRADING, {
      "GET /account-details": () => monthsOf(FLAT_A).map((m) => ({ ...m, value: owed })),
    });
    const { startReading } = await open(api);
    await screen.findByTestId(addOf(FLAT_A));
    server.losing = 1;
    server.listDown = true;
    await press(addOf(FLAT_A));
    owed = -110_000;
    void startReading();
    await listGivesUp();
    server.listDown = false;
    await press(addOf(FLAT_A));
    expect(added(server.rows, FLAT_A)).toBe(1);
    expect(screen.getByText(RECORD_FORM.alreadyAdded)).toBeOnTheScreen();
  });

  it("is added when it never landed, though an account of the same name was added since", async () => {
    let refusing = true;
    const { api, server } = flump(TRADING, {
      "GET /accounts": () => [mortgage(FLAT_A, "Flat"), mortgage(FLAT_B, "Flat")],
      "POST /tax-records": (body) => {
        if (refusing) {
          return fail("unavailable", 503);
        }
        const row = taxRecord({
          ...CreateTaxRecordRequest.parse(body),
          id: `00000000-0000-4000-8000-00000000090${server.rows.length}`,
        });
        server.rows.push(row);
        return row;
      },
    });
    await open(api);
    await press(addOf(FLAT_A));
    refusing = false;
    await press(addOf(FLAT_B));
    await press(addOf(FLAT_A));
    expect(added(server.rows, FLAT_A)).toBe(1);
    expect(added(server.rows, FLAT_B)).toBe(1);
  });

  it.each([
    ["the one that landed goes first", FLAT_B],
    ["the one that never landed goes first", FLAT_A],
  ])("is added once beside another lost one of the same name: %s", async (_name, first) => {
    const { api, server } = flump(TRADING, {
      "GET /accounts": () => [mortgage(FLAT_A, "Flat"), mortgage(FLAT_B, "Flat")],
    });
    await open(api);
    await screen.findByTestId(addOf(FLAT_A));
    server.listDown = true;
    server.refusing = true;
    await press(addOf(FLAT_A));
    server.refusing = false;
    server.losing = 1;
    await press(addOf(FLAT_B));
    await listGivesUp();
    server.listDown = false;
    await press(addOf(first));
    for (const id of [FLAT_A, FLAT_B]) {
      if (screen.queryByTestId(addOf(id))) {
        await press(addOf(id));
      }
    }
    expect(added(server.rows, FLAT_A)).toBe(1);
    expect(added(server.rows, FLAT_B)).toBe(1);
    expect(screen.queryByText(RECORD_FORM.alreadyAdded)).toBeNull();
  });

  it("is not added beside the first when that was moved to another tax year since", async () => {
    const { api, server } = flump(TRADING);
    await open(api);
    await screen.findByTestId(addOf(FLAT_A));
    server.losing = 1;
    server.listDown = true;
    await press(addOf(FLAT_A));
    await listGivesUp();
    server.listDown = false;
    server.rows = server.rows.map((r) =>
      r.accountId === FLAT_A ? { ...r, date: "2027-04-06" } : r,
    );
    await press(addOf(FLAT_A));
    expect(added(server.rows, FLAT_A)).toBe(1);
    expect(screen.getByText(RECORD_FORM.alreadyAdded)).toBeOnTheScreen();
  });

  it("is added again when the first one was deleted on the website since", async () => {
    const { api, server } = flump(TRADING);
    const { readEverything } = await open(api);
    await screen.findByTestId(addOf(FLAT_A));
    server.losing = 1;
    await press(addOf(FLAT_A));
    expect(screen.queryByTestId(addOf(FLAT_A))).toBeNull();
    server.rows = [...TRADING];
    await readEverything();
    await press(addOf(FLAT_A));
    expect(added(server.rows, FLAT_A)).toBe(1);
    expect(screen.queryByTestId(addOf(FLAT_A))).toBeNull();
  });
});

describe("rate dates after a clash", () => {
  const RATED = [{ startDate: "2026-04-01", endDate: "2027-03-31", ratePct: 3 }];
  const rated = { ...mortgage(FLAT_A, "Flat A"), ratePeriods: RATED };
  it("saves what was typed when only the balance changed elsewhere", async () => {
    const elsewhere = { ...rated, balance: 119_000, updatedAt: "2026-11-01T09:00:00.000Z" };
    let saved = rated;
    const { api } = flump(TRADING, {
      "GET /accounts": () => [saved],
      [`PATCH /accounts/${FLAT_A}`]: () => {
        if (saved === elsewhere) {
          return elsewhere;
        }
        saved = elsewhere;
        return fail("client", 412);
      },
    });
    await open(api);
    await press(`self-assessment-figures-${FLAT_A}-rate-dates`);
    await typeRate("4.75");
    await press("rate-dates-save");
    const sent = api.calls.filter((c) => c.method === "PATCH");
    expect(sent.map((c) => [c.ifMatch, c.body])).toEqual([
      [`"${rated.updatedAt}"`, { ratePeriods: [{ ...RATED[0], ratePct: 4.75 }] }],
      [`"${elsewhere.updatedAt}"`, { ratePeriods: [{ ...RATED[0], ratePct: 4.75 }] }],
    ]);
    expect(screen.queryByTestId("rate-dates-sheet")).toBeNull();
  });

  it("keeps what is typed after the clash when the account is read again", async () => {
    let saved = rated;
    const { api } = flump(TRADING, {
      "GET /accounts": () => [saved],
      [`PATCH /accounts/${FLAT_A}`]: () => {
        saved = {
          ...rated,
          updatedAt: "2026-11-01T09:00:00.000Z",
          ratePeriods: [{ startDate: "2026-04-01", endDate: "2027-03-31", ratePct: 4 }],
        };
        return fail("client", 412);
      },
    });
    const { readEverything } = await open(api);
    await press(`self-assessment-figures-${FLAT_A}-rate-dates`);
    await typeRate("5");
    await press("rate-dates-save");
    expect(screen.getByTestId("rate-dates-error")).toBeOnTheScreen();
    expect(screen.getByTestId("rate-dates-rate-1")).toHaveDisplayValue("4");
    await typeRate("4.75");
    saved = { ...saved, balance: 118_000, updatedAt: "2026-11-02T09:00:00.000Z" };
    await readEverything();
    expect(screen.getByTestId("rate-dates-rate-1")).toHaveDisplayValue("4.75");
  });
});

const androidTap = async (element: Parameters<typeof fireEvent.press>[0]) => {
  await fireEvent.press(element);
  await settle();
};
const back = (sheet: string) => fireEvent(screen.getByTestId(sheet), "requestClose");

describe("Back on Android, once a sheet holds a form that starts clean", () => {
  it("asks for what was typed, and not after Add and start another took it", async () =>
    onPlatform("android", async () => {
      const { api } = flump(TRADING);
      await open(api);
      await androidTap(await screen.findByRole("button", { name: "Add income or expense" }));
      await androidTap(screen.getByRole("button", { name: "Self-employed income" }));
      await fireEvent.changeText(await screen.findByTestId("tax-record-form-name"), "Teaching");
      await fireEvent.changeText(screen.getByTestId("tax-record-form-amount"), "300");
      await back("tax-record-sheet");
      expect(screen.getByText(DISCARD.title)).toBeOnTheScreen();
      await androidTap(screen.getByRole("button", { name: DISCARD.cancel }));
      await androidTap(await screen.findByTestId("tax-record-form-save-another"));
      expect(screen.getByTestId("tax-record-form-name")).toHaveDisplayValue("");
      await back("tax-record-sheet");
      expect(screen.queryByText(DISCARD.title)).toBeNull();
      expect(screen.queryByTestId("tax-record-sheet")).toBeNull();
    }));

  it("does not ask once rate dates were read again after a clash", async () =>
    onPlatform("android", async () => {
      let saved: object = mortgage(FLAT_A, "Flat A");
      const { api } = flump(TRADING, {
        "GET /accounts": () => [saved],
        [`PATCH /accounts/${FLAT_A}`]: () => {
          saved = {
            ...mortgage(FLAT_A, "Flat A"),
            updatedAt: "2026-11-01T09:00:00.000Z",
            ratePeriods: [{ startDate: "2026-04-01", endDate: "2027-03-31", ratePct: 4 }],
          };
          return fail("client", 412);
        },
      });
      await open(api);
      await androidTap(await screen.findByTestId(`self-assessment-figures-${FLAT_A}-rate-dates`));
      await androidTap(await screen.findByTestId("rate-dates-remove-1"));
      await androidTap(await screen.findByTestId("rate-dates-save"));
      expect(screen.getByTestId("rate-dates-rate-1")).toHaveDisplayValue("4");
      await back("rate-dates-sheet");
      expect(screen.queryByText(DISCARD.title)).toBeNull();
      expect(screen.queryByTestId("rate-dates-sheet")).toBeNull();
    }));
});

describe("deleting a year", () => {
  const ROWS = Array.from({ length: 24 }, (_, i) =>
    taxRecord({
      id: `00000000-0000-4000-8000-${String(100 + i).padStart(12, "0")}`,
      name: `Record ${i}`,
      date: "2026-05-01",
    }),
  );
  it("sends every record in one request", async () => {
    const { api, server } = flump(ROWS, {
      "POST /tax-records/bulk-delete": () => {
        server.rows = [];
        return { deleted: ROWS.length };
      },
    });
    await open(api);
    await deleteYear();
    const sent = api.calls.filter((c) => c.method !== "GET");
    expect(sent.map((c) => c.body)).toEqual([{ ids: ROWS.map((r) => r.id) }]);
    expect(screen.getByText("Records for 2026/27 deleted")).toBeOnTheScreen();
  });

  it("says it is done when the records went but the answer was lost", async () => {
    const { api, server } = flump(ROWS, {
      "POST /tax-records/bulk-delete": () => {
        server.rows = [];
        return fail("unavailable", 504);
      },
    });
    await open(api);
    await deleteYear();
    expect(screen.getByText("Records for 2026/27 deleted")).toBeOnTheScreen();
    expect(screen.queryByTestId("self-assessment-hero")).toBeNull();
  });

  it("does not take a closed area's 404 for records already gone", async () => {
    const { api } = flump(ROWS, {
      "POST /tax-records/bulk-delete": () => fail("client", 404, "feature_disabled"),
    });
    await open(api);
    await deleteYear();
    expect(screen.getByTestId("self-assessment-delete-year-error")).toHaveTextContent(
      "We could not delete those records. Try again.",
    );
    expect(screen.getByTestId("self-assessment-hero")).toBeOnTheScreen();
  });
});

const editing = (rowsOf: () => Array<TaxRecordDto>, id: string): Record<string, FakeRoute> => ({
  [`PATCH /tax-records/${id}`]: (body) => {
    const row = rowsOf().find((r) => r.id === id);
    return row ? Object.assign(row, body) : fail("not-found", 404);
  },
});
const typeAmount = async (text: string) => {
  await user().clear(screen.getByTestId("tax-record-form-amount"));
  await user().type(screen.getByTestId("tax-record-form-amount"), text);
};

const typeRecord = async (name: string, amount: string) => {
  await user().press(await screen.findByRole("button", { name: "Add income or expense" }));
  await user().press(screen.getByRole("button", { name: "Self-employed income" }));
  await user().type(await screen.findByTestId("tax-record-form-name"), name);
  await typeAmount(amount);
};

describe("a typed record whose answer was lost", () => {
  const NEW_ROW = "00000000-0000-4000-8000-000000000901";
  it("is changed, not added again, when its amount was corrected before the retry", async () => {
    const { api, server } = flump(
      [LAST_YEAR],
      editing(() => server.rows, NEW_ROW),
    );
    await open(api);
    await typeRecord("Design work", "40");
    server.losing = 1;
    await press("tax-record-form-save");
    await typeAmount("45");
    server.listDown = true;
    await press("tax-record-form-save");
    await listGivesUp();
    expect(screen.getByTestId("tax-record-form-error")).toBeOnTheScreen();
    expect(server.rows).toHaveLength(2);
    server.listDown = false;
    await press("tax-record-form-save");
    expect(screen.queryByTestId("tax-record-sheet")).toBeNull();
    expect(server.rows.map((r) => [r.name, r.amount])).toEqual([
      ["Client", LAST_YEAR.amount],
      ["Design work", 45],
    ]);
  });

  it("is added again when it was deleted on the website before the retry", async () => {
    const { api, server } = flump([LAST_YEAR]);
    await open(api);
    await typeRecord("Design work", "40");
    server.losing = 1;
    await press("tax-record-form-save");
    server.rows = [LAST_YEAR];
    await press("tax-record-form-save");
    expect(screen.queryByTestId("tax-record-sheet")).toBeNull();
    expect(server.rows.map((r) => r.name)).toEqual(["Client", "Design work"]);
  });

  it("is added as it is now when the first try never landed", async () => {
    const { api, server } = flump([LAST_YEAR]);
    await open(api);
    await typeRecord("Design work", "40");
    server.refusing = true;
    await press("tax-record-form-save");
    server.refusing = false;
    await typeAmount("45");
    await press("tax-record-form-save");
    expect(server.rows.slice(1).map((r) => [r.name, r.amount])).toEqual([["Design work", 45]]);
  });

  it("is not taken for records a refused copy made", async () => {
    const { api, server } = flump([LAST_YEAR]);
    await open(api);
    server.refusing = true;
    await openCopy();
    await press("copy-tax-year-copy");
    await press("copy-tax-year-cancel");
    server.refusing = false;
    await typeRecord("Design work", "40");
    server.losing = 1;
    await press("tax-record-form-save");
    await press("tax-record-form-cancel");
    await openCopy();
    await press("copy-tax-year-copy");
    expect(screen.getByText("1 record copied into 2026/27")).toBeOnTheScreen();
    expect(server.rows.map((r) => r.name)).toEqual(["Client", "Design work", "Client"]);
  });
});
