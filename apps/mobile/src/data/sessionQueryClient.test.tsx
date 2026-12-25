import { randomUUID } from "node:crypto";
import { useQueryClient } from "@tanstack/react-query";
import { act, render, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { memoryOutboxDevice } from "../testing/outboxDevice";
import { useAccountWrites } from "./accountWrites";
import type { AccountWrites, AccountWriteResult } from "./accountWrites";
import { fail, fakeApi, SessionData, sessionCache } from "./fakeApi";
import { OutboxProvider, useOutboxContext } from "./OutboxProvider";
import type { OutboxContextValue } from "./OutboxProvider";
import { usePayHistoryChanges } from "./payHistory";
import type { PayHistoryChanges } from "./payHistory";
import { queryKeys } from "./queryKeys";

const VERSION = "2026-12-14T09:00:00.000Z";

const entry = (id: string) => ({
  id,
  startMonth: "2026-04",
  kind: "salary" as const,
  amount: 32_000,
  current: true,
  createdAt: VERSION,
  updatedAt: VERSION,
});

function PayScreen({ onChanges }: { onChanges(changes: PayHistoryChanges): void }) {
  onChanges(usePayHistoryChanges(VERSION));
  return null;
}

/** Stands in for a request's answer until the request is made. */
const notYet = () => undefined;

/** What a screen handed out once it rendered. */
function need<T>(value: T | null): T {
  if (value === null) {
    throw new Error("the screen has not rendered");
  }
  return value;
}

const ACCOUNT_ID = "33333333-3333-4333-8333-333333333333";

/** The outbox beside the session's cache, as `DataLayer` in `app/_layout.tsx` puts it. */
function Outbox({
  device,
  api,
  children,
}: {
  device: ReturnType<typeof memoryOutboxDevice>["device"];
  api: ReturnType<typeof fakeApi>["client"];
  children: ReactNode;
}) {
  return (
    <OutboxProvider device={device} api={api} queryClient={useQueryClient()} offline={false}>
      {children}
    </OutboxProvider>
  );
}

function AccountScreen({
  onWrites,
}: {
  onWrites(writes: AccountWrites, outbox: OutboxContextValue | null): void;
}) {
  onWrites(useAccountWrites(), useOutboxContext());
  return null;
}

describe("useSessionQueryClient", () => {
  it("keeps a save that answers after sign-out out of the next person's memory", async () => {
    let answer: (list: unknown) => void = notYet;
    const api = fakeApi({
      "POST /user-profile/pay-history": () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    });
    const seen = sessionCache();
    const changes: { current: PayHistoryChanges | null } = { current: null };
    const app = (signedIn: boolean) => (
      <SessionData signedIn={signedIn} client={api.client} seen={seen}>
        {signedIn ? (
          <PayScreen
            onChanges={(next) => {
              changes.current = next;
            }}
          />
        ) : null}
      </SessionData>
    );
    const view = await render(app(true));
    let saving: Promise<void> = Promise.resolve();
    await act(async () => {
      saving = need(changes.current).add({ startMonth: "2026-04", kind: "salary", amount: 32_000 });
    });
    // The person signs out, and the next one signs in, before Flump answers the save.
    await view.rerender(app(false));
    await view.rerender(app(true));
    await act(async () => {
      answer({ entries: [entry(randomUUID())] });
      await saving;
    });
    expect(seen.current.getQueryData(queryKeys.payHistory(VERSION))).toBeUndefined();
    expect(seen.current.getQueryCache().getAll()).toEqual([]);
  });

  it("keeps nothing to send later from a save that could not reach Flump after sign-out", async () => {
    let unreached: () => void = notYet;
    const api = fakeApi({
      [`PATCH /accounts/${ACCOUNT_ID}`]: () =>
        new Promise((_resolve, reject) => {
          unreached = () => {
            try {
              fail("unavailable");
            } catch (error) {
              reject(error);
            }
          };
        }),
    });
    const phone = memoryOutboxDevice();
    const seen = sessionCache();
    const writes: { current: AccountWrites | null } = { current: null };
    const waiting: { current: OutboxContextValue | null } = { current: null };
    const app = (signedIn: boolean) => (
      <SessionData signedIn={signedIn} client={api.client} seen={seen}>
        <Outbox device={phone.device} api={api.client}>
          {signedIn ? (
            <AccountScreen
              onWrites={(next, outbox) => {
                writes.current = next;
                waiting.current = outbox;
              }}
            />
          ) : null}
        </Outbox>
      </SessionData>
    );
    const view = await render(app(true));
    await waitFor(() => expect(waiting.current?.outbox.getState().edits).toEqual([]));
    seen.current.setQueryData(queryKeys.accounts(), [{ id: ACCOUNT_ID, name: "Current account" }]);
    let saving: Promise<AccountWriteResult> = Promise.resolve({ status: "saved" });
    await act(async () => {
      saving = need(writes.current).update(ACCOUNT_ID, { name: "Old person's account" }, null);
    });
    await view.rerender(app(false));
    await view.rerender(app(true));
    let result: AccountWriteResult | null = null;
    await act(async () => {
      unreached();
      result = await saving;
    });
    expect(result).toEqual({ status: "failed", kind: "unknown" });
    // Neither in memory, where the next person's screens read it, nor on the phone.
    expect(need(waiting.current).outbox.getState().edits).toEqual([]);
    expect(phone.saved()).toEqual([]);
    expect(seen.current.getQueryCache().getAll()).toEqual([]);
  });

  it("keeps the same cache while the person stays signed in", async () => {
    const seen = sessionCache();
    const app = <SessionData signedIn client={null} seen={seen} />;
    const view = await render(app);
    seen.current.setQueryData(queryKeys.accounts(), [{ name: "Current account" }]);
    await view.rerender(app);
    expect(seen.current.getQueryData(queryKeys.accounts())).toEqual([{ name: "Current account" }]);
  });

  it("drops every cached answer once nobody is signed in", async () => {
    const seen = sessionCache();
    const view = await render(<SessionData signedIn client={null} seen={seen} />);
    const first = seen.current;
    first.setQueryData(queryKeys.accounts(), [{ name: "Current account" }]);
    await view.rerender(<SessionData signedIn={false} client={null} seen={seen} />);
    expect(first.getQueryData(queryKeys.accounts())).toBeUndefined();
    expect(seen.current.getQueryData(queryKeys.accounts())).toBeUndefined();
  });
});
