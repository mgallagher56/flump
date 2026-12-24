import {
  BATCH_LIST,
  CHANGE_STAGED_BATCH,
  DISCARDED_BATCH,
  STAGED_BATCH,
} from "@flump/finance-engine/imports-fixtures";
import { act, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { Alert } from "react-native";
import { ApiProvider } from "../../data/ApiProvider";
import { fail, fakeApi, fakePage, testQueryClient, withApi } from "../../data/fakeApi";
import { cursorOf, onTheWire } from "../../data/importsTestData";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { Imports } from "./Imports";
import type { ImportsProps } from "./Imports";

// The staged batches expire on 20 Nov 2026 10:00 UTC: this is 17 Nov, so 3 days are left.
const NOW = new Date("2026-11-17T10:00:00.000Z");

const props = (over: Partial<ImportsProps> = {}): ImportsProps => ({
  offline: false,
  onRetry: jest.fn(),
  onSignOut: jest.fn(),
  onOpenImport: jest.fn(),
  now: NOW,
  ...over,
});

async function show(routes: Parameters<typeof fakeApi>[0], over: Partial<ImportsProps> = {}) {
  const api = fakeApi(routes);
  const p = props(over);
  const { ui } = withApi(<Imports {...p} />, api.client);
  await render(ui);
  return { api, p };
}

describe("Imports", () => {
  it("lists every import with its date, status, outcome and, while waiting, the days left", async () => {
    await show({ "GET /imports": () => BATCH_LIST.map(onTheWire) });
    await waitFor(() => expect(screen.getByTestId("imports-list")).toBeOnTheScreen());
    expect(
      screen.getByRole("link", {
        name: "Review import received 14 Nov 2026. Easy access saver and Stocks ISA, August 2026 to October 2026. Ready to review. 6 monthly balances to review. This import expires in 3 days.",
      }),
    ).toBeOnTheScreen();
    // 3 new + 1 overwrite saved: 4.
    expect(
      screen.getByRole("link", {
        name: "View import received 13 Nov 2026. Stocks ISA, October 2026. Saved. 4 saved.",
      }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("link", {
        name: "View import received 13 Nov 2026. Accounts and balances. Undone. 4 monthly balances.",
      }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("link", {
        name: "View import received 1 Nov 2026. Accounts and balances. Expired. Cleared without saving.",
      }),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("imports-description")).toBeOnTheScreen();
  });

  it("says a change set's expiry and outcome in its own words", async () => {
    await show(
      { "GET /imports": () => [onTheWire(CHANGE_STAGED_BATCH)] },
      { now: new Date("2026-12-16T10:00:00.000Z") },
    );
    await waitFor(() => expect(screen.getByTestId("imports-list")).toBeOnTheScreen());
    // 2 added + 2 edited + 3 deleted = 7 changes; one day left.
    expect(screen.getByText("7 changes to review")).toBeOnTheScreen();
    expect(screen.getByText("These changes expire in 1 day.")).toBeOnTheScreen();
  });

  it("opens the review of the import that was pressed", async () => {
    const user = userEvent.setup();
    const { p } = await show({ "GET /imports": () => [onTheWire(STAGED_BATCH)] });
    await waitFor(() => expect(screen.getByTestId("imports-list")).toBeOnTheScreen());
    await user.press(screen.getByTestId(`import-open-${STAGED_BATCH.batchId}`));
    expect(p.onOpenImport).toHaveBeenCalledWith(STAGED_BATCH.batchId);
  });

  it("follows the cursor to the last page", async () => {
    const older = {
      ...STAGED_BATCH,
      batchId: "b0000000-0000-4000-8000-000000000009",
      createdAt: "2026-10-01T09:00:00.000Z",
    };
    const { api } = await show({
      "GET /imports": (query) =>
        cursorOf(query) === "next"
          ? [onTheWire(older)]
          : fakePage([onTheWire(STAGED_BATCH)], "next"),
    });
    await waitFor(() =>
      expect(screen.getByTestId(`import-open-${older.batchId}`)).toBeOnTheScreen(),
    );
    expect(screen.getByTestId(`import-open-${STAGED_BATCH.batchId}`)).toBeOnTheScreen();
    expect(api.calls.map((c) => c.body)).toEqual([{}, { cursor: "next" }]);
  });

  it("discards a waiting import from its row once confirmed, and shows it as discarded", async () => {
    const user = userEvent.setup();
    const alert: jest.SpyInstance = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    let discarded = false;
    const { api } = await show({
      "GET /imports": () => [onTheWire(discarded ? DISCARDED_BATCH : STAGED_BATCH)],
      [`POST /imports/${STAGED_BATCH.batchId}/discard`]: () => {
        discarded = true;
        return onTheWire(DISCARDED_BATCH);
      },
    });
    await user.press(await screen.findByRole("button", { name: /^Discard / }));
    expect(api.calls.some((c) => c.method === "POST")).toBe(false);
    const buttons: Array<{ text?: string; onPress?: () => void }> = alert.mock.calls.at(-1)?.[2];
    await act(async () => buttons.find((b) => b.text === "Discard import")?.onPress?.());
    expect(await screen.findByText("Discarded")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: /^Discard / })).toBeNull();
    alert.mockRestore();
  });

  it("says there are none yet, with web's words", async () => {
    await show({ "GET /imports": () => [] });
    await waitFor(() => expect(screen.getByTestId("imports-empty")).toBeOnTheScreen());
    expect(screen.getByText("No imports yet")).toBeOnTheScreen();
  });

  it("a failed read is a failure with Try again, never an empty list", async () => {
    const user = userEvent.setup();
    let fails = true;
    const { api } = await show({
      "GET /imports": () => (fails ? fail("client", 400) : [onTheWire(STAGED_BATCH)]),
    });
    await waitFor(() => expect(screen.getByTestId("imports-error")).toBeOnTheScreen());
    expect(screen.queryByTestId("imports-empty")).toBeNull();
    fails = false;
    await user.press(screen.getByTestId("imports-retry"));
    await waitFor(() => expect(screen.getByTestId("imports-list")).toBeOnTheScreen());
    expect(api.requestPage.mock.calls.length).toBeGreaterThan(1);
  });

  it("offline it shows the Offline state and sends nothing", async () => {
    const { api } = await show(
      { "GET /imports": () => [onTheWire(STAGED_BATCH)] },
      { offline: true },
    );
    expect(screen.getByText("We could not reach Flump")).toBeOnTheScreen();
    expect(api.calls).toEqual([]);
  });

  it("holds at 200% text", async () => {
    const api = fakeApi({ "GET /imports": () => BATCH_LIST.map(onTheWire) });
    // The text scale comes from the helper's own theme, so the screen is wrapped in the data door alone.
    const ui = (
      <ApiProvider client={api.client} queryClient={testQueryClient()}>
        <Imports {...props()} />
      </ApiProvider>
    );
    await expectHoldsAtDoubleText(ui, {
      ready: () => waitFor(() => expect(screen.getByTestId("imports-list")).toBeOnTheScreen()),
    });
  });
});
