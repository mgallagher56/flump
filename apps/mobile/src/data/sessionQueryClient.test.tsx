import { randomUUID } from "node:crypto";
import type { ApiClient } from "@flump/api-client";
import { useQueryClient } from "@tanstack/react-query";
import { act, render, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { memoryOutboxDevice } from "../testing/outboxDevice";
import { useAccountWrites } from "./accountWrites";
import type { AccountWrites, AccountWriteResult } from "./accountWrites";
import { useApi, useReceiptDevice } from "./ApiProvider";
import { fail, fakeApi, SessionData, sessionCache } from "./fakeApi";
import { OutboxProvider, useOutboxContext } from "./OutboxProvider";
import type { OutboxContextValue } from "./OutboxProvider";
import { usePayHistoryChanges } from "./payHistory";
import type { PayHistoryChanges } from "./payHistory";
import { queryKeys } from "./queryKeys";
import type { ReadyReceipt, ReceiptDevice } from "./receiptFiles";
import { useTaxRecordWrites } from "./taxRecords";
import type { TaxRecordWrites } from "./taxRecords";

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
  offline = false,
  children,
}: {
  device: ReturnType<typeof memoryOutboxDevice>["device"];
  api: ReturnType<typeof fakeApi>["client"];
  offline?: boolean;
  children: ReactNode;
}) {
  return (
    <OutboxProvider device={device} api={api} queryClient={useQueryClient()} offline={offline}>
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

const RECORD_ID = "44444444-4444-4444-8444-444444444444";

const RECEIPT_FILE: ReadyReceipt = {
  uri: "file:///cache/manipulated/1.jpg",
  name: "ink.jpg",
  mimeType: "image/jpeg",
};

function TaxScreen({
  onWrites,
}: {
  onWrites(writes: TaxRecordWrites, receipts: ReceiptDevice | null): void;
}) {
  onWrites(useTaxRecordWrites(), useReceiptDevice());
  return null;
}

function ClientScreen({ onClient }: { onClient(client: ApiClient | null): void }) {
  onClient(useApi());
  return null;
}

describe("useSessionQueryClient", () => {
  it("refuses a request from a session that has ended before it leaves the phone", async () => {
    const api = fakeApi({ "GET /accounts": () => [] });
    const seen = sessionCache();
    const held: { current: ApiClient | null } = { current: null };
    const app = (signedIn: boolean) => (
      <SessionData signedIn={signedIn} client={api.client} seen={seen}>
        {signedIn ? (
          <ClientScreen
            onClient={(next) => {
              held.current = next;
            }}
          />
        ) : null}
      </SessionData>
    );
    const view = await render(app(true));
    const old = need(held.current);
    await view.rerender(app(false));
    await view.rerender(app(true));
    await expect(
      old.request("/accounts", { schema: null, allowEmpty: true }),
    ).rejects.toMatchObject({
      code: "signed_out",
    });
    expect(api.calls).toEqual([]);
  });

  it("sends no receipt for a record whose save answered after sign-out", async () => {
    const api = fakeApi({});
    const upload = fakeApi({ [`PUT /tax-records/${RECORD_ID}/receipt`]: () => ({}) });
    const receipts: ReceiptDevice = {
      uploadApi: upload.client,
      bytesOf: jest.fn(async () => new Blob(["jpeg"])),
      pick: jest.fn(),
      prepare: jest.fn(),
      download: jest.fn(async () => ({ kind: "ready" as const, uri: "file:///cache/r.jpg" })),
      discard: jest.fn(),
      discardChosen: jest.fn(async () => undefined),
      open: jest.fn(),
    };
    const seen = sessionCache();
    const writes: { current: TaxRecordWrites | null } = { current: null };
    const device: { current: ReceiptDevice | null } = { current: null };
    const app = (signedIn: boolean) => (
      <SessionData signedIn={signedIn} client={api.client} seen={seen} receipts={receipts}>
        {signedIn ? (
          <TaxScreen
            onWrites={(next, held) => {
              writes.current = next;
              device.current = held;
            }}
          />
        ) : null}
      </SessionData>
    );
    const view = await render(app(true));
    const old = need(writes.current);
    const oldDevice = need(device.current);
    // The record's save answers once the person has signed out and the next one signed in: the
    // form then sends its receipt, with whatever token the phone holds now.
    await view.rerender(app(false));
    await view.rerender(app(true));
    await act(async () => {
      await old.uploadReceipt(RECORD_ID, RECEIPT_FILE);
    });
    expect(upload.calls).toEqual([]);
    // The chosen file is still let go.
    expect(receipts.discardChosen).toHaveBeenCalledWith(RECEIPT_FILE);
    // Nor does its viewer fetch a stored receipt with the next person's token.
    await expect(oldDevice.download("/tax-records/x/receipt", "image/jpeg")).resolves.toEqual({
      kind: "ended",
    });
    expect(receipts.download).not.toHaveBeenCalled();
  });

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

  it("settles and drops none of the next person's waiting edits through an ended session", async () => {
    const api = fakeApi({});
    const phone = memoryOutboxDevice();
    const seen = sessionCache();
    const waiting: { current: OutboxContextValue | null } = { current: null };
    const app = (signedIn: boolean) => (
      <SessionData signedIn={signedIn} client={api.client} seen={seen}>
        <Outbox device={phone.device} api={api.client} offline>
          <AccountScreen
            onWrites={(_writes, outbox) => {
              waiting.current = outbox;
            }}
          />
        </Outbox>
      </SessionData>
    );
    const view = await render(app(true));
    await waitFor(() => expect(waiting.current?.outbox.getState().edits).toEqual([]));
    const old = need(waiting.current).outbox;
    await view.rerender(app(false));
    await view.rerender(app(true));
    // The next person changes an account while Flump is out of reach: it waits to be sent.
    const next = need(waiting.current).outbox;
    await act(async () => {
      await next.update({
        kind: "account.update",
        target: ACCOUNT_ID,
        body: { name: "Next person's account" },
        base: { name: "Current account" },
        version: VERSION,
      });
    });
    const [kept] = next.getState().edits;
    if (!kept) {
      throw new Error("the edit was not kept");
    }
    // The old session's screens then delete that row, drop the edit or answer a clash on it.
    await act(async () => {
      await old.forget(ACCOUNT_ID);
    });
    expect(next.getState().edits).toEqual([kept]);
    await expect(old.discard(kept.id)).resolves.toBe(false);
    expect(next.getState().edits).toEqual([kept]);
    await expect(old.resolve(kept.id, "mine")).rejects.toThrow("Signed out");
    expect(next.getState().edits).toEqual([kept]);
    expect(api.calls).toEqual([]);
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
