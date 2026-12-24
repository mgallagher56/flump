import { renderHook } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { fakeApi, testQueryClient, withApi } from "./fakeApi";
import { queryKeys } from "./queryKeys";
import { useSplitCostsReading } from "./splitCosts";
import { GROUP, LISBON, LISBON_ACTIVITY } from "./splitCostsTestData";

const SAVED_AT = Date.parse("2026-12-20T11:00:00.000Z");

describe("useSplitCostsReading", () => {
  let logged: jest.SpyInstance;
  beforeEach(() => {
    logged = jest.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => logged.mockRestore());

  it.each([
    ["the list", null, queryKeys.splitGroups(), []],
    ["one group", GROUP, queryKeys.splitGroup(GROUP), { group: LISBON, activity: LISBON_ACTIVITY }],
  ])("tells of %s as held, sending nothing and logging nothing", async (_, id, key, held) => {
    const api = fakeApi({});
    const queryClient = testQueryClient();
    queryClient.setQueryData<unknown>(key, held, { updatedAt: SAVED_AT });
    const { result } = await renderHook(() => useSplitCostsReading(id), {
      wrapper: ({ children }: { children: ReactNode }) =>
        withApi(children, api.client, queryClient).ui,
    });
    expect(result.current).toMatchObject({ readable: true, ownSavedAt: SAVED_AT });
    expect(api.calls).toEqual([]);
    expect(logged.mock.calls).toEqual([]);
  });

  it("says nothing is held before the first read", async () => {
    const api = fakeApi({});
    const { result } = await renderHook(() => useSplitCostsReading(null), {
      wrapper: ({ children }: { children: ReactNode }) => withApi(children, api.client).ui,
    });
    expect(result.current).toMatchObject({ readable: false, ownSavedAt: null });
    expect(api.calls).toEqual([]);
  });
});
