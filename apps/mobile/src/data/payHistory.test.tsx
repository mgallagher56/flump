import { randomUUID } from "node:crypto";
import { etagFor } from "@flump/api-contract";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { ApiProvider } from "./ApiProvider";
import { fail, fakeApi, testQueryClient } from "./fakeApi";
import { usePayHistory, usePayHistoryChanges } from "./payHistory";
import { queryKeys } from "./queryKeys";

const VERSION = "2026-12-14T09:00:00.000Z";
const LIST = "GET /user-profile/pay-history";

const entry = (id: string) => ({
  id,
  startMonth: "2026-04",
  kind: "salary" as const,
  amount: 32_000,
  current: true,
  createdAt: VERSION,
  updatedAt: VERSION,
});

async function setUp(routes: Parameters<typeof fakeApi>[0]) {
  const api = fakeApi(routes);
  const queryClient = testQueryClient();
  const { result } = await renderHook(() => usePayHistoryChanges(VERSION), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ApiProvider client={api.client} queryClient={queryClient}>
        {children}
      </ApiProvider>
    ),
  });
  queryClient.setQueryData(queryKeys.userProfile(), null);
  return {
    api,
    result,
    cached: () => queryClient.getQueryData(queryKeys.payHistory(VERSION)),
    /** The pay the profile holds may have changed elsewhere too, so it is read again. */
    profileStale: () => queryClient.getQueryState(queryKeys.userProfile())?.isInvalidated,
  };
}

describe("the pay history", () => {
  it("is read again when the profile changes", async () => {
    const api = fakeApi({ [LIST]: () => ({ entries: [] }) });
    const { result, rerender } = await renderHook(
      ({ version }: { version: string }) => usePayHistory(version, true),
      {
        initialProps: { version: VERSION },
        wrapper: ({ children }: { children: ReactNode }) => (
          <ApiProvider client={api.client} queryClient={testQueryClient()}>
            {children}
          </ApiProvider>
        ),
      },
    );
    await waitFor(() => expect(result.current.data).toEqual({ entries: [] }));
    await rerender({ version: "2026-12-15T09:00:00.000Z" });
    await waitFor(() => expect(api.calls).toHaveLength(2));
  });

  it("sends the version it read with a change, and keeps the list it gets back", async () => {
    const row = entry(randomUUID());
    const { api, result, cached, profileStale } = await setUp({
      [`PATCH /user-profile/pay-history/${row.id}`]: () => ({ entries: [row] }),
    });
    await act(async () => result.current.change(row, { startMonth: "2026-04" }));
    expect(api.calls.at(0)).toMatchObject({
      body: { startMonth: "2026-04" },
      ifMatch: etagFor(VERSION),
    });
    expect(cached()).toEqual({ entries: [row] });
    expect(profileStale()).toBe(true);
  });

  it("says a change made elsewhere apart from a failure", async () => {
    const id = randomUUID();
    const path = `PATCH /user-profile/pay-history/${id}`;
    const moved = await setUp({ [path]: () => fail("client", 412) });
    await act(async () => {
      await expect(moved.result.current.change(entry(id), { correction: true })).rejects.toThrow(
        "This was changed somewhere else.",
      );
    });
    expect(moved.profileStale()).toBe(true);
    const down = await setUp({ [path]: () => fail("unavailable", 503) });
    await act(async () => {
      await expect(down.result.current.change(entry(id), { correction: true })).rejects.toThrow(
        "We could not save that. Nothing has changed. Try again.",
      );
    });
  });

  it("counts a row already gone as removed, and shows the list as it stands", async () => {
    const id = randomUUID();
    const left = entry(randomUUID());
    const { result, cached } = await setUp({
      [`DELETE /user-profile/pay-history/${id}`]: () => fail("not-found", 404),
      [LIST]: () => ({ entries: [left] }),
    });
    await act(async () => result.current.remove(id));
    expect(cached()).toEqual({ entries: [left] });
  });
});
