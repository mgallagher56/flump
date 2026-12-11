import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { useState } from "react";
import { Text } from "../../components/Text/Text";
import { TextField } from "../../components/TextField/TextField";
import { OFFLINE_HEADING } from "../../copy/auth";
import { OFFLINE_EDITS, SAVED_FIGURES } from "../../copy/offline";
import { testQueryClient } from "../../data/fakeApi";
import type { QueuedEdit } from "../../data/outbox";
import { OutboxProvider } from "../../data/OutboxProvider";
import { queryKeys } from "../../data/queryKeys";
import { ShellContext } from "../../navigation/shell";
import type { Shell } from "../../navigation/shell";
import { memoryOutboxDevice } from "../../testing/outboxDevice";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { OfflineReading } from "./OfflineReading";

const NOW = Date.UTC(2026, 10, 27, 12);

async function reading(over: Partial<Shell>, readable?: boolean) {
  const shell: Shell = {
    offline: false,
    signOut: jest.fn(),
    retry: jest.fn(),
    marketingOrigin: "https://m.test.invalid",
    webAppOrigin: null,
    ...over,
  };
  await render(
    <ThemeProvider scheme="light">
      <ShellContext.Provider value={shell}>
        <OfflineReading readable={readable} now={() => NOW}>
          <Text>£9,876</Text>
        </OfflineReading>
      </ShellContext.Provider>
    </ThemeProvider>,
  );
  return shell;
}

describe("OfflineReading", () => {
  it("online: the screen alone, no notice", async () => {
    await reading({});
    expect(screen.getByText("£9,876")).toBeOnTheScreen();
    expect(screen.queryByTestId("saved-figures-notice")).toBeNull();
  });

  it("offline with saved figures: the screen under the notice of their age", async () => {
    // One hour: 3,600,000 ms.
    await reading({ offline: true, saved: { savedAt: NOW - 3_600_000 } });
    expect(screen.getByText("£9,876")).toBeOnTheScreen();
    expect(screen.getByTestId("saved-figures-notice")).toHaveTextContent(
      SAVED_FIGURES.lastUpdated("1 hour ago"),
      { exact: false },
    );
  });

  it("offline while the cache is read: a spinner, no figure and not the offline screen", async () => {
    await reading({ offline: true, saved: null, restoringSaved: true });
    expect(screen.getByRole("progressbar")).toBeOnTheScreen();
    expect(screen.queryByText("£9,876")).toBeNull();
    expect(screen.queryByText(OFFLINE_HEADING)).toBeNull();
  });

  it("offline with nothing saved: the offline screen, and no figure", async () => {
    await reading({ offline: true, saved: null, restoringSaved: false });
    expect(screen.getByText(OFFLINE_HEADING)).toBeOnTheScreen();
    expect(screen.queryByText("£9,876")).toBeNull();
  });

  it("offline with saved figures but not this screen's own read: the offline screen, no notice", async () => {
    // The retirement plan, an optional sealed read (S21 ruling 1).
    await reading({ offline: true, saved: { savedAt: NOW - 3_600_000 } }, false);
    expect(screen.getByText(OFFLINE_HEADING)).toBeOnTheScreen();
    expect(screen.queryByTestId("saved-figures-notice")).toBeNull();
    expect(screen.queryByText("£9,876")).toBeNull();
  });

  it("online, an unread optional read changes nothing", async () => {
    await reading({}, false);
    expect(screen.getByText("£9,876")).toBeOnTheScreen();
    expect(screen.queryByText(OFFLINE_HEADING)).toBeNull();
  });
});

describe("OfflineReading with the screen's own optional read (S21 ruling 1)", () => {
  const HOUR = 3_600_000;
  /** Fresh while no older than 7 days, as the cache judges it with an honest clock. */
  const isSavedFresh = (savedAt: number) => NOW - savedAt <= 7 * 24 * HOUR;

  async function own(over: Partial<Shell>, ownSavedAt: number | null) {
    const onOwnTooOld = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <ShellContext.Provider
          value={{
            offline: true,
            signOut: jest.fn(),
            retry: jest.fn(),
            marketingOrigin: "https://m.test.invalid",
            webAppOrigin: null,
            isSavedFresh,
            ...over,
          }}
        >
          <OfflineReading ownSavedAt={ownSavedAt} onOwnTooOld={onOwnTooOld} now={() => NOW}>
            <Text>£9,876</Text>
          </OfflineReading>
        </ShellContext.Provider>
      </ThemeProvider>,
    );
    return onOwnTooOld;
  }

  it("an own read older than the rest: the notice gives the own read's age", async () => {
    await own({ saved: { savedAt: NOW - HOUR } }, NOW - 3 * HOUR);
    expect(screen.getByTestId("saved-figures-notice")).toHaveTextContent(
      SAVED_FIGURES.lastUpdated("3 hours ago"),
      { exact: false },
    );
  });

  it("an own read newer than the rest: the notice gives the rest's age", async () => {
    await own({ saved: { savedAt: NOW - 3 * HOUR } }, NOW - HOUR);
    expect(screen.getByTestId("saved-figures-notice")).toHaveTextContent(
      SAVED_FIGURES.lastUpdated("3 hours ago"),
      { exact: false },
    );
  });

  it("an own read exactly 7 days old still shows (the edge)", async () => {
    const onOwnTooOld = await own({ saved: { savedAt: NOW - HOUR } }, NOW - 7 * 24 * HOUR);
    expect(screen.getByText("£9,876")).toBeOnTheScreen();
    expect(onOwnTooOld).not.toHaveBeenCalled();
  });

  it("an own read past 7 days: the offline screen, no notice, and the read is dropped", async () => {
    const onOwnTooOld = await own({ saved: { savedAt: NOW - HOUR } }, NOW - 7 * 24 * HOUR - 1);
    expect(screen.getByText(OFFLINE_HEADING)).toBeOnTheScreen();
    expect(screen.queryByText("£9,876")).toBeNull();
    expect(screen.queryByTestId("saved-figures-notice")).toBeNull();
    expect(onOwnTooOld).toHaveBeenCalledTimes(1);
  });

  it("online, an old own read is never judged", async () => {
    const onOwnTooOld = await own({ offline: false }, NOW - 30 * 24 * HOUR);
    expect(screen.getByText("£9,876")).toBeOnTheScreen();
    expect(onOwnTooOld).not.toHaveBeenCalled();
  });
});

/** A screen holding typed input in its own state, as an open form does. */
function TypedScreen() {
  const [text, setText] = useState("");
  return (
    <>
      <Text>£9,876</Text>
      <TextField accessibilityLabel="Name" value={text} onChangeText={setText} />
    </>
  );
}

const tree = (shell: Shell) => (
  <ThemeProvider scheme="light">
    <ShellContext.Provider value={shell}>
      <OfflineReading now={() => NOW}>
        <TypedScreen />
      </OfflineReading>
    </ShellContext.Provider>
  </ThemeProvider>
);

describe("OfflineReading when the connection drops mid-session (E12 S7 follow-up)", () => {
  const base: Shell = {
    offline: false,
    signOut: jest.fn(),
    retry: jest.fn(),
    marketingOrigin: "https://m.test.invalid",
    webAppOrigin: null,
  };

  it("keeps the screen, and what it holds, through the cache read and under the notice", async () => {
    const { rerender } = await render(tree(base));
    await fireEvent.changeText(screen.getByLabelText("Name"), "Water");
    // The cache is still being read: the screen stays, never a spinner in its place.
    await act(async () => rerender(tree({ ...base, offline: true, restoringSaved: true })));
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.getByLabelText("Name").props.value).toBe("Water");
    await act(async () =>
      rerender(tree({ ...base, offline: true, saved: { savedAt: NOW - 3_600_000 } })),
    );
    expect(screen.getByTestId("saved-figures-notice")).toBeOnTheScreen();
    expect(screen.getByLabelText("Name").props.value).toBe("Water");
    // Back online: the notice goes and the screen is still the same one.
    await act(async () => rerender(tree(base)));
    expect(screen.queryByTestId("saved-figures-notice")).toBeNull();
    expect(screen.getByLabelText("Name").props.value).toBe("Water");
  });
});

describe("OfflineReading with changes kept on this phone (11 December 2026)", () => {
  const gymId = "11111111-1111-4111-8111-111111111111";
  const waitingEdit = (over: Partial<QueuedEdit> = {}): QueuedEdit => ({
    id: "e1",
    kind: "budget.update",
    queuedAt: NOW,
    target: gymId,
    body: { amount: 40 },
    base: { amount: 35 },
    version: "2026-11-26T10:00:00.000Z",
    ...over,
  });

  async function withEdits(over: Partial<Shell>, saved: ReadonlyArray<QueuedEdit>) {
    const phone = memoryOutboxDevice(saved);
    const queryClient = testQueryClient();
    queryClient.setQueryData(queryKeys.budgetEntries(), [{ id: gymId, name: "Gym", amount: 35 }]);
    const shell: Shell = {
      offline: false,
      signOut: jest.fn(),
      retry: jest.fn(),
      marketingOrigin: "https://m.test.invalid",
      webAppOrigin: null,
      ...over,
    };
    await render(
      <ThemeProvider scheme="light">
        <QueryClientProvider client={queryClient}>
          <OutboxProvider
            device={phone.device}
            api={null}
            queryClient={queryClient}
            offline={shell.offline}
          >
            <ShellContext.Provider value={shell}>
              <OfflineReading now={() => NOW}>
                <Text>£9,876</Text>
              </OfflineReading>
            </ShellContext.Provider>
          </OutboxProvider>
        </QueryClientProvider>
      </ThemeProvider>,
    );
    return phone;
  }

  it("offline, the notice says changes are kept and how many wait, in place of 'Changes need a connection'", async () => {
    await withEdits({ offline: true, saved: { savedAt: NOW - 3_600_000 } }, [waitingEdit()]);
    const notice = await screen.findByText(OFFLINE_EDITS.waiting(1), { exact: false });
    expect(notice).toHaveTextContent(
      `${SAVED_FIGURES.lastUpdated("1 hour ago")} ${OFFLINE_EDITS.someKept} ${OFFLINE_EDITS.waiting(1)}`,
    );
  });

  it("offline with nothing waiting, the notice says only that changes are kept", async () => {
    await withEdits({ offline: true, saved: { savedAt: NOW - 3_600_000 } }, []);
    expect(screen.getByTestId("saved-figures-notice")).toHaveTextContent(
      `${SAVED_FIGURES.lastUpdated("1 hour ago")} ${OFFLINE_EDITS.someKept}`,
    );
  });

  it("a clash shows above the page online too, by the row's name, and keeping the other device's version drops it", async () => {
    const phone = await withEdits({}, [
      waitingEdit({ check: { reason: "clash", theirs: { amount: 38 }, version: null } }),
    ]);
    expect(await screen.findByTestId("changes-to-check-count")).toHaveTextContent(
      OFFLINE_EDITS.toCheck(1),
    );
    // No notice online: the box stands alone above the screen.
    expect(screen.queryByTestId("saved-figures-notice")).toBeNull();
    await fireEvent.press(screen.getByTestId("changes-to-check-open"));
    expect(screen.getByText(OFFLINE_EDITS.clash("Gym"))).toBeOnTheScreen();
    expect(
      screen.getByLabelText(
        `Amount. ${OFFLINE_EDITS.onThisPhone}: £40.00. ${OFFLINE_EDITS.savedElsewhere}: £38.00.`,
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByText(OFFLINE_EDITS.keepTheirs));
    await waitFor(() => expect(screen.queryByTestId("changes-to-check")).toBeNull());
    // Only the amount changed, and that was the clash: nothing is left to send.
    expect(phone.saved()).toEqual([]);
  });

  it("an edit that needs nothing shows no box", async () => {
    await withEdits({}, [waitingEdit()]);
    await act(async () => {});
    expect(screen.queryByTestId("changes-to-check")).toBeNull();
  });
});
