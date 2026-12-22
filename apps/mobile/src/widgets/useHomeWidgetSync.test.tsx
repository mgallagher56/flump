import { act, render } from "@testing-library/react-native";
import type { SessionState } from "../auth/sessionMachine";
import { SessionProvider } from "../auth/SessionProvider";
import { ApiProvider } from "../data/ApiProvider";
import { fakeApi, testQueryClient } from "../data/fakeApi";
import { queryKeys } from "../data/queryKeys";
import { household, routes } from "../features/check-in/checkInTestData";
import { fakeApp } from "../testing/fakeAppSession";
import { useHomeWidgetSync } from "./useHomeWidgetSync";

function Bridge() {
  useHomeWidgetSync();
  return null;
}

const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));

/** Signed in with this pick and these areas open (null: the flags have not been read). */
async function show(
  features: ReadonlyArray<string> | null,
  quickActions: Array<string>,
  state: SessionState = { status: "signedIn" },
) {
  const showQuickActions = jest.fn();
  const h = household([{ name: "Current account", type: "Current", balance: 1000 }]);
  const client = testQueryClient();
  client.setQueryData(queryKeys.userProfile(), { ...h.profile, quickActions });
  if (features !== null) {
    client.setQueryData(queryKeys.features(), { features });
  }
  const app = fakeApp(state, { homeWidgets: { showQuickActions, clear: async () => {} } });
  await render(
    <SessionProvider app={app.app}>
      <ApiProvider client={fakeApi(routes(h)).client} queryClient={client}>
        <Bridge />
      </ApiProvider>
    </SessionProvider>,
  );
  return { showQuickActions };
}

describe("useHomeWidgetSync (F4)", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("shows the saved quick actions, in order", async () => {
    const { showQuickActions } = await show(
      ["homeWidget", "budget", "accountsList", "checkIn"],
      ["checkIn", "addExpense"],
    );
    expect(showQuickActions).toHaveBeenCalledWith(["checkIn", "addExpense"]);
  });

  it("shows none while the rollout switch is off", async () => {
    const { showQuickActions } = await show(["budget"], ["addExpense"]);
    expect(showQuickActions).toHaveBeenCalledWith([]);
  });

  it("leaves the widget alone while the switches are not known", async () => {
    const { showQuickActions } = await show(null, ["addExpense"]);
    expect(showQuickActions).not.toHaveBeenCalled();
    await settle();
  });

  it.each<SessionState>([{ status: "signedOut", notice: null }, { status: "restoredOffline" }])(
    "leaves the widget alone while $status, whatever is still in memory",
    async (state) => {
      const { showQuickActions } = await show(["homeWidget", "budget"], ["addExpense"], state);
      expect(showQuickActions).not.toHaveBeenCalled();
    },
  );
});
