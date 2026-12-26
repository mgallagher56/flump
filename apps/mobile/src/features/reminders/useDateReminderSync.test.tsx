import type { FeatureKey } from "@flump/api-contract";
import { FEATURE_KEYS } from "@flump/api-contract";
import { act, render } from "@testing-library/react-native";
import { AppState } from "react-native";
import type { AppStateStatus } from "react-native";
import { SessionProvider } from "../../auth/SessionProvider";
import { sheetUp } from "../../components/SheetModal/openSheets";
import { ApiProvider } from "../../data/ApiProvider";
import { ACME, TAX_RETURN } from "../../data/businessTestData";
import { fail, fakeApi, testQueryClient } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { queryKeys } from "../../data/queryKeys";
import { memoryDateReminders } from "../../device/dateReminders";
import { fakeApp } from "../../testing/fakeAppSession";
import { household, routes } from "../check-in/checkInTestData";
import { reminderKinds } from "./reminderDates";
import { useDateReminderSync } from "./useDateReminderSync";

const mockPush = jest.fn();
const mockPushOptions = jest.fn();
jest.mock("expo-router", () => ({
  router: {
    push: (href: unknown, options: unknown) => {
      mockPush(href);
      mockPushOptions(options);
    },
  },
}));

let clock = new Date(2026, 11, 22, 12);
const now = () => clock;

function Bridge() {
  useDateReminderSync(now);
  return null;
}

const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));

function home(fixedRateEndDate: string | null = "2027-03-31") {
  const h = household([{ name: "Mortgage", type: "Mortgage", balance: -186_000 }]);
  h.accounts = h.accounts.map((account) => ({ ...account, fixedRateEndDate }));
  return h;
}

async function open(
  reminders: ReturnType<typeof memoryDateReminders>,
  over: Record<string, FakeRoute> = {},
) {
  const api = fakeApi(routes(home(), over));
  const queryClient = testQueryClient();
  const app = fakeApp({ status: "signedIn" }, { dateReminders: reminders });
  await render(
    <SessionProvider app={app.app}>
      <ApiProvider client={api.client} queryClient={queryClient}>
        <Bridge />
      </ApiProvider>
    </SessionProvider>,
  );
  await settle();
  await settle();
  return { api, queryClient };
}

const days = (reminders: ReturnType<typeof memoryDateReminders>) =>
  [...reminders.fakeNotifications.pending.values()].map(({ trigger }) =>
    "date" in trigger ? trigger.date : null,
  );

const withBusiness = (over: Record<string, FakeRoute> = {}) => {
  const h = home();
  h.profile.enabledPages = ["business", "mortgage"];
  return routes(h, { "GET /business": () => ACME, ...over });
};

describe("useDateReminderSync", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockPush.mockClear();
    clock = new Date(2026, 11, 22, 12);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("with nothing turned on, reads nothing and schedules nothing", async () => {
    const reminders = memoryDateReminders({ now });
    const { api } = await open(reminders);
    expect(api.calls).toEqual([]);
    expect(reminders.fakeNotifications.scheduled).toEqual([]);
  });

  it("schedules the saved date on launch, then follows a changed lead time and a changed date", async () => {
    const reminders = memoryDateReminders({ choices: { fixedRate: "1m" }, now });
    const { queryClient } = await open(reminders);
    expect(days(reminders)).toEqual([new Date(2027, 1, 28, 9)]);
    expect(reminders.fakeNotifications.permissionRequests).toBe(0);

    await act(async () => void (await reminders.turnOn("fixedRate", "2w")));
    await settle();
    expect(days(reminders)).toEqual([new Date(2027, 2, 17, 9)]);

    await act(async () => {
      queryClient.setQueryData(queryKeys.accounts(), home("2028-03-31").accounts);
    });
    await settle();
    expect(days(reminders)).toEqual([new Date(2028, 2, 17, 9)]);

    // The mortgage deleted, or its date taken off: no reminder is left behind.
    await act(async () => {
      queryClient.setQueryData(queryKeys.accounts(), []);
    });
    await settle();
    expect(days(reminders)).toEqual([]);
  });

  it.each(["GET /accounts", "GET /user-profile", "GET /features"])(
    "a failed %s cancels nothing",
    async (route) => {
      const reminders = memoryDateReminders({ choices: { fixedRate: "1m" }, now });
      await reminders.sync([{ kind: "fixedRate", date: "2027-03-31" }]);
      await open(reminders, { [route]: () => fail("client", 400) });
      expect(days(reminders)).toEqual([new Date(2027, 1, 28, 9)]);
      expect(reminders.fakeNotifications.cancelled).not.toContain("date-reminder-fixedRate-1");
    },
  );

  describe("the business's dates", () => {
    it("schedules those still to do and ahead, and follows one marked as done", async () => {
      const reminders = memoryDateReminders({ choices: { business: "1w" }, now });
      const { queryClient } = await open(reminders, withBusiness());
      await act(async () => jest.advanceTimersByTimeAsync(50));
      expect(days(reminders)).toEqual([new Date(2026, 11, 28, 9)]);
      expect([...reminders.fakeNotifications.pending.values()]).toMatchObject([
        {
          body: "A date you saved for your business in Flump is 4 January 2027.",
          route: "/business/dates",
        },
      ]);
      await act(async () => {
        queryClient.setQueryData(queryKeys.business(), {
          ...ACME,
          dates: [{ ...TAX_RETURN, dueOn: "2027-12-20" }],
        });
      });
      await settle();
      expect(days(reminders)).toEqual([new Date(2027, 11, 13, 9)]);
    });

    it("keeps its reminders while it cannot be read, and the others still follow", async () => {
      const reminders = memoryDateReminders({ choices: { business: "1w", fixedRate: "1m" }, now });
      await reminders.sync([{ kind: "business", date: "2027-01-04" }]);
      await open(reminders, withBusiness({ "GET /business": () => fail("client", 400) }));
      await settle();
      expect(days(reminders)).toEqual([new Date(2026, 11, 28, 9), new Date(2027, 1, 28, 9)]);
    });

    it("does not read the business for someone who did not ask for them", async () => {
      const reminders = memoryDateReminders({ choices: { fixedRate: "1m" }, now });
      const { api } = await open(reminders, withBusiness());
      expect(api.calls.map((call) => call.path)).not.toContain("/business");
      expect(days(reminders)).toEqual([new Date(2027, 1, 28, 9)]);
    });
  });

  it("the area switched off cancels them, and keeps the choice for when it is back", async () => {
    const reminders = memoryDateReminders({ choices: { fixedRate: "1m" }, now });
    await reminders.sync([{ kind: "fixedRate", date: "2027-03-31" }]);
    await open(reminders, {
      "GET /features": () => ({ features: FEATURE_KEYS.filter((key) => key !== "dateReminders") }),
    });
    expect(days(reminders)).toEqual([]);
    expect(reminders.getState().choices).toEqual({ fixedRate: "1m" });
  });

  it("back at the front, a permission taken away is noticed", async () => {
    const listeners = new Set<(state: AppStateStatus) => void>();
    jest.spyOn(AppState, "addEventListener").mockImplementation((_, listener) => {
      listeners.add(listener);
      return { remove: () => void listeners.delete(listener) };
    });
    const reminders = memoryDateReminders({ choices: { fixedRate: "1m" }, now });
    await open(reminders);
    reminders.fakeNotifications.setGranted(false);
    await act(async () => {
      for (const listener of listeners) {
        listener("active");
      }
    });
    await settle();
    expect(reminders.getState()).toMatchObject({ choices: {}, permissionDenied: true });
  });

  it("a tapped reminder opens the page its date is on, live and from a cold start", async () => {
    const reminders = memoryDateReminders({ now });
    reminders.fakeNotifications.setLastTap("/page/mortgage");
    await open(reminders);
    expect(mockPush.mock.calls).toEqual([["/page/mortgage"]]);
    expect(mockPushOptions).toHaveBeenLastCalledWith({ withAnchor: true });
    // A form over the page is waited for, so the page never opens beneath it.
    const formGone = sheetUp({ close: undefined });
    await act(async () => {
      reminders.fakeNotifications.emitTap("/check-in");
      reminders.fakeNotifications.emitTap("/page/tax");
    });
    expect(mockPush).toHaveBeenCalledTimes(1);
    formGone();
    await act(() => jest.advanceTimersByTimeAsync(1000));
    expect(mockPush.mock.calls).toEqual([["/page/mortgage"], ["/page/tax"]]);
  });
});

describe("reminderKinds", () => {
  const all: Array<FeatureKey> = [...FEATURE_KEYS];
  const facts = {
    accounts: [{ type: "Mortgage" }, { type: "Credit Card" }],
    enabledPages: ["mortgage", "debt", "tax"],
    country: "GB",
    features: all,
    businessDates: null as Parameters<typeof reminderKinds>[0]["businessDates"],
    today: "2026-12-22",
  };
  const kinds = (over: Partial<typeof facts>) =>
    reminderKinds({ ...facts, ...over }).map(({ kind }) => kind);

  it("offers a kind only where the person has it and its page shows", () => {
    expect(kinds({})).toEqual(["fixedRate", "zeroPercent", "selfAssessment"]);
    expect(kinds({ accounts: [] })).toEqual(["selfAssessment"]);
    expect(kinds({ enabledPages: ["mortgage", "debt"] })).toEqual(["fixedRate", "zeroPercent"]);
    expect(kinds({ enabledPages: ["tax"] })).toEqual(["selfAssessment"]);
    expect(kinds({ features: all.filter((key) => key !== "mortgage") })).toEqual([
      "zeroPercent",
      "selfAssessment",
    ]);
  });

  it("offers no Self Assessment dates outside the UK, and nothing while the area is off", () => {
    expect(kinds({ country: "IE" })).toEqual(["fixedRate", "zeroPercent"]);
    expect(kinds({ features: all.filter((key) => key !== "dateReminders") })).toEqual([]);
  });

  it("offers the business's dates once there is a business, even one with none saved", () => {
    const enabledPages = ["tax", "business"];
    expect(kinds({ enabledPages })).toEqual(["selfAssessment"]);
    expect(kinds({ enabledPages, businessDates: [] })).toEqual(["selfAssessment", "business"]);
    expect(kinds({ enabledPages: ["tax"], businessDates: [] })).toEqual(["selfAssessment"]);
  });
});
