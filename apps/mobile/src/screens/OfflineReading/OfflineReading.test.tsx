import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";
import { Text } from "../../components/Text/Text";
import { TextField } from "../../components/TextField/TextField";
import { OFFLINE_HEADING } from "../../copy/auth";
import { SAVED_FIGURES } from "../../copy/offline";
import { ShellContext } from "../../navigation/shell";
import type { Shell } from "../../navigation/shell";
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
