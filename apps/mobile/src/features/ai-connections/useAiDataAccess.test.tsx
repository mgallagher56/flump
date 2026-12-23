import { etagFor } from "@flump/api-contract";
import type { AiDataAccessResponse } from "@flump/api-contract";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import { useAiDataAccess } from "./useAiDataAccess";

const AT = "2026-12-20T10:00:00.000Z";
const SAVED: AiDataAccessResponse = {
  dataSets: ["budget"],
  showPersonalDetails: false,
  version: 2,
  updatedAt: AT,
};

function setUp(
  put: () => AiDataAccessResponse = () => ({ ...SAVED, dataSets: ["accounts"], version: 3 }),
) {
  let reads = 0;
  const api = fakeApi({
    "GET /ai-data-access": () => {
      reads += 1;
      return { ...SAVED, version: SAVED.version + reads - 1 };
    },
    "PUT /ai-data-access": put,
  });
  const wrapper = ({ children }: { children: ReactElement }) =>
    withApi(children, api.client, testQueryClient()).ui;
  return { api, wrapper, reads: () => reads };
}

const stale = (status: number, code?: string) => () =>
  fail(status >= 500 ? "server" : "client", status, code);

describe("useAiDataAccess", () => {
  beforeEach(() => jest.useRealTimers());

  it("reads the saved choices and saves with their version", async () => {
    const { api, wrapper } = setUp();
    const { result } = await renderHook(() => useAiDataAccess({ online: true }), { wrapper });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.access).toEqual(SAVED);
    await act(() => result.current.save({ dataSets: ["accounts"], showPersonalDetails: false }));
    expect(api.calls.at(-1)).toEqual({
      method: "PUT",
      path: "/ai-data-access",
      body: { dataSets: ["accounts"], showPersonalDetails: false, version: 2 },
      ifMatch: etagFor(AT),
    });
    expect(result.current.access?.version).toBe(3);
  });

  it("reads nothing while offline", async () => {
    const { api, wrapper } = setUp();
    const { result } = await renderHook(() => useAiDataAccess({ online: false }), { wrapper });
    expect(result.current.status).toBe("loading");
    expect(api.calls).toHaveLength(0);
  });

  it.each([
    [412, "precondition_failed"],
    [409, "conflict"],
  ])("a stale save (%i %s) says the settings changed somewhere else", async (status, code) => {
    const { wrapper } = setUp(stale(status, code));
    const { result } = await renderHook(() => useAiDataAccess({ online: true }), { wrapper });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    await expect(result.current.save({ dataSets: [], showPersonalDetails: false })).rejects.toThrow(
      "These settings changed somewhere else. Reload to see them.",
    );
    expect(result.current.access).toEqual(SAVED);
  });

  it("any other failed save gives the fixed line", async () => {
    const { wrapper } = setUp(stale(500));
    const { result } = await renderHook(() => useAiDataAccess({ online: true }), { wrapper });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    await expect(result.current.save({ dataSets: [], showPersonalDetails: false })).rejects.toThrow(
      "Your choices could not be saved. Try again in a moment.",
    );
  });

  it("reads the choices back when an answer is lost, and counts a save that landed", async () => {
    const { wrapper } = setUp(stale(500));
    const { result } = await renderHook(() => useAiDataAccess({ online: true }), { wrapper });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    // The next read gives this choice, at the version after the one read first.
    await act(() => result.current.save({ dataSets: ["budget"], showPersonalDetails: false }));
    expect(result.current.access?.version).toBe(3);
  });

  it("shows what is saved when a failed save reads back something else", async () => {
    const { wrapper } = setUp(stale(500));
    const { result } = await renderHook(() => useAiDataAccess({ online: true }), { wrapper });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    await act(() =>
      expect(result.current.save({ dataSets: [], showPersonalDetails: false })).rejects.toThrow(
        "Your choices could not be saved. Try again in a moment.",
      ),
    );
    expect(result.current.access).toEqual({ ...SAVED, version: 3 });
  });

  it("drops a read that began before a save", async () => {
    const slowRead = Promise.withResolvers<AiDataAccessResponse>();
    let reads = 0;
    const api = fakeApi({
      "GET /ai-data-access": () => {
        reads += 1;
        return reads === 1 ? SAVED : slowRead.promise;
      },
      "PUT /ai-data-access": () => ({ ...SAVED, dataSets: ["accounts"], version: 3 }),
    });
    const { result } = await renderHook(() => useAiDataAccess({ online: true }), {
      wrapper: ({ children }: { children: ReactElement }) =>
        withApi(children, api.client, testQueryClient()).ui,
    });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    await act(async () => result.current.reload());
    expect(reads).toBe(2);
    await act(() => result.current.save({ dataSets: ["accounts"], showPersonalDetails: false }));
    await act(async () => slowRead.resolve(SAVED));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.access?.dataSets).toEqual(["accounts"]);
  });

  it("reads again on reload", async () => {
    const { wrapper, reads } = setUp();
    const { result } = await renderHook(() => useAiDataAccess({ online: true }), { wrapper });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    await act(async () => {
      result.current.reload();
    });
    await waitFor(() => expect(result.current.access?.version).toBe(3));
    expect(reads()).toBe(2);
  });
});
