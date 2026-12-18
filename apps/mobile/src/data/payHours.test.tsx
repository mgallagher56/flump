import { randomUUID } from "node:crypto";
import { act, renderHook } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { ApiProvider } from "./ApiProvider";
import { fail, fakeApi, testQueryClient } from "./fakeApi";
import { usePayHoursChanges } from "./payHours";
import type { PayHoursList } from "./payHours";
import { queryKeys } from "./queryKeys";

const VERSION = "2026-12-14T09:00:00.000Z";

const entry = (id: string) => ({
  id,
  periodStart: "2026-12-07",
  periodEnd: "2026-12-13",
  hours: 35,
  createdAt: VERSION,
  updatedAt: VERSION,
});

function setUp(routes: Parameters<typeof fakeApi>[0]) {
  const api = fakeApi(routes);
  const queryClient = testQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ApiProvider client={api.client} queryClient={queryClient}>
      {children}
    </ApiProvider>
  );
  return { api, queryClient, wrapper };
}

describe("usePayHoursChanges remove", () => {
  it("removes with DELETE and keeps the list the server answers with", async () => {
    const id = randomUUID();
    const { queryClient, wrapper } = setUp({
      [`DELETE /user-profile/pay-hours/${id}`]: () => ({ entries: [], loggedHoursAWeek: null }),
    });
    queryClient.setQueryData<PayHoursList>(queryKeys.payHours(), {
      entries: [entry(id)],
      loggedHoursAWeek: 35,
    });
    const { result } = await renderHook(() => usePayHoursChanges(), { wrapper });
    await act(async () => {
      await result.current.remove.mutateAsync(id);
    });
    expect(queryClient.getQueryData(queryKeys.payHours())).toEqual({
      entries: [],
      loggedHoursAWeek: null,
    });
  });

  it("a stretch already gone (404) counts as removed: the list is read again, no failure", async () => {
    const id = randomUUID();
    const other = randomUUID();
    // Another device removed `id`; the server still holds `other`.
    const { queryClient, wrapper } = setUp({
      [`DELETE /user-profile/pay-hours/${id}`]: () => fail("not-found", 404),
      "GET /user-profile/pay-hours": () => ({ entries: [entry(other)], loggedHoursAWeek: 35 }),
    });
    queryClient.setQueryData<PayHoursList>(queryKeys.payHours(), {
      entries: [entry(id), entry(other)],
      loggedHoursAWeek: 35,
    });
    const { result } = await renderHook(() => usePayHoursChanges(), { wrapper });
    await act(async () => {
      await result.current.remove.mutateAsync(id);
    });
    expect(queryClient.getQueryData(queryKeys.payHours())).toEqual({
      entries: [entry(other)],
      loggedHoursAWeek: 35,
    });
  });

  it("any other failure is reported", async () => {
    const id = randomUUID();
    const { wrapper } = setUp({
      [`DELETE /user-profile/pay-hours/${id}`]: () => fail("unavailable"),
    });
    const { result } = await renderHook(() => usePayHoursChanges(), { wrapper });
    await act(async () => {
      await expect(result.current.remove.mutateAsync(id)).rejects.toThrow();
    });
  });
});
