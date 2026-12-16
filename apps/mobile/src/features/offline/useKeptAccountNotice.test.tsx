/**
 * The "kept" notice for a change to an account (`useKeptAccountNotice`, review 16 December 2026):
 * held by the outbox's provider, said once by the page in front, and gone with the change or the
 * wipe at sign-out, so a later visit or the next person never sees it.
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";
import type { ReactNode } from "react";
import { AccessibilityInfo } from "react-native";
import { Button } from "../../components/Button/Button";
import { Toast } from "../../components/Toast/Toast";
import { OFFLINE_EDITS } from "../../copy/offline";
import { useAccountWrites } from "../../data/accountWrites";
import { fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import { OutboxProvider, useOutboxContext } from "../../data/OutboxProvider";
import { FocusedScreen } from "../../navigation/screenFocus";
import { memoryOutboxDevice } from "../../testing/outboxDevice";
import { useKeptAccountNotice } from "./useKeptAccountNotice";

/** Whether the page under test is the one in front, as the navigator would say. */
const mockFocus = { value: true };
jest.mock("expo-router", () => ({ useIsFocused: () => mockFocus.value }));

const ACCOUNT = "22222222-2222-4222-8222-222222222222";
const OTHER = "33333333-3333-4333-8333-333333333333";
const V1 = "2026-12-16T09:00:00.000Z";

/** A save from this phone: kept, as the provider is offline. */
function Saver({ id, label }: { id: string; label: string }) {
  const writes = useAccountWrites();
  const [balance, setBalance] = useState(100);
  return (
    <Button
      label={label}
      onPress={() => {
        setBalance((b) => b + 1);
        void writes.update(id, { balance }, V1);
      }}
    />
  );
}

/** A page that says the kept notice, keyed by its count as the screens key theirs. */
function Page({ account, testID }: { account?: string; testID: string }) {
  const kept = useKeptAccountNotice(account);
  return kept ? <Toast key={kept.count} message={kept.message} testID={testID} /> : null;
}

/** Throws away what waits on the phone, as "Changes to check" does. */
function Discard() {
  const outbox = useOutboxContext()?.outbox;
  return (
    <Button
      label="Throw away"
      onPress={() => {
        for (const edit of outbox?.getState().edits ?? []) {
          void outbox?.discard(edit.id);
        }
      }}
    />
  );
}

/** The Mortgage page under its focus, a new element each render so focus is read again. */
const coveredPage = () => (
  <FocusedScreen>
    <Page testID="mortgage-kept" />
  </FocusedScreen>
);

/** The provider, offline, on a phone whose sign-out can be fired (`signOut`). */
function harness() {
  const phone = memoryOutboxDevice();
  const cleared = new Set<() => void>();
  const device = {
    ...phone.device,
    subscribeCleared(listener: () => void) {
      cleared.add(listener);
      return () => {
        cleared.delete(listener);
      };
    },
  };
  const queryClient = testQueryClient();
  const api = fakeApi({});
  const tree = (children: ReactNode) =>
    withApi(
      <OutboxProvider device={device} api={api.client} queryClient={queryClient} offline>
        <Discard />
        <Saver id={ACCOUNT} label="Save account" />
        <Saver id={OTHER} label="Save other" />
        {children}
      </OutboxProvider>,
      api.client,
      queryClient,
    ).ui;
  return {
    phone,
    tree,
    signOut: () => {
      for (const listener of cleared) {
        listener();
      }
    },
  };
}

const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));
const press = async (label: string) => {
  await fireEvent.press(screen.getByRole("button", { name: label }));
  await settle();
};

describe("useKeptAccountNotice", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockFocus.value = true;
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("says each kept change once on the page in front, announced again for a second", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    announce.mockClear();
    const h = harness();
    await render(h.tree(<Page account={ACCOUNT} testID="page-kept" />));
    await settle();
    expect(screen.queryByTestId("page-kept")).toBeNull();
    await press("Save account");
    expect(h.phone.saved()).toHaveLength(1);
    expect(screen.getByTestId("page-kept")).toHaveTextContent(OFFLINE_EDITS.kept);
    await press("Save account");
    const said = announce.mock.calls.filter(([text]) => text === OFFLINE_EDITS.kept);
    expect(said).toHaveLength(2);
  });

  it("an account's page leaves another account's notice for the page that shows it", async () => {
    const h = harness();
    await render(
      h.tree(
        <>
          <Page account={ACCOUNT} testID="page-kept" />
          <Page testID="list-kept" />
        </>,
      ),
    );
    await settle();
    await press("Save other");
    expect(screen.queryByTestId("page-kept")).toBeNull();
    expect(screen.getByTestId("list-kept")).toHaveTextContent(OFFLINE_EDITS.kept);
  });

  it("waits while the page is covered by the edit form, and says it once back in front", async () => {
    const h = harness();
    mockFocus.value = false;
    const view = await render(h.tree(coveredPage()));
    await settle();
    await press("Save account");
    expect(screen.queryByTestId("mortgage-kept")).toBeNull();
    mockFocus.value = true;
    await view.rerender(h.tree(coveredPage()));
    await settle();
    expect(screen.getByTestId("mortgage-kept")).toHaveTextContent(OFFLINE_EDITS.kept);
  });

  it("is not said again on a later visit once shown", async () => {
    const h = harness();
    const view = await render(h.tree(<Page account={ACCOUNT} testID="page-kept" />));
    await settle();
    await press("Save account");
    expect(screen.getByTestId("page-kept")).toBeOnTheScreen();
    // Leave the page and come back, the change still waiting on the phone.
    await view.rerender(h.tree(null));
    await view.rerender(h.tree(<Page account={ACCOUNT} testID="page-kept" />));
    await settle();
    expect(h.phone.saved()).toHaveLength(1);
    expect(screen.queryByTestId("page-kept")).toBeNull();
  });

  it("does not outlive sign-out", async () => {
    const h = harness();
    const view = await render(h.tree(null));
    await settle();
    // Kept with no page in front to say it (a deep-linked edit form that went back elsewhere).
    await press("Save account");
    expect(h.phone.saved()).toHaveLength(1);
    await act(async () => h.signOut());
    await settle();
    expect(h.phone.saved()).toEqual([]);
    await view.rerender(h.tree(<Page account={ACCOUNT} testID="page-kept" />));
    await settle();
    expect(screen.queryByTestId("page-kept")).toBeNull();
  });

  it("goes once its change is thrown away, unseen", async () => {
    const h = harness();
    const view = await render(h.tree(null));
    await settle();
    await press("Save account");
    expect(h.phone.saved()).toHaveLength(1);
    await press("Throw away");
    expect(h.phone.saved()).toEqual([]);
    await view.rerender(h.tree(<Page account={ACCOUNT} testID="page-kept" />));
    await settle();
    expect(screen.queryByTestId("page-kept")).toBeNull();
  });
});
