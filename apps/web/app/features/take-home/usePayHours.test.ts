import { PayHoursChangeResponse, PayHoursListResponse } from "@flump/api-contract";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { BackendError } from "~/services/backend-error";

/** The options the hook passes to apiFetch. */
interface FetchOptions {
  method?: string;
  schema?: typeof PayHoursListResponse;
  signal?: AbortSignal;
}
const apiFetch = vi.fn<(path: string, options?: FetchOptions) => Promise<PayHoursListResponse>>();
vi.mock("~/services/api-client", () => ({
  apiFetch: (path: string, options?: FetchOptions) => apiFetch(path, options),
}));
const revalidate = vi.fn();
vi.mock("react-router", () => ({ useRevalidator: () => ({ revalidate }) }));

const { usePayHours } = await import("./usePayHours");

const VERSION = "2026-12-14T09:00:00.000Z";
const entry = (id: string) => ({
  id,
  periodStart: "2026-12-07",
  periodEnd: "2026-12-13",
  hours: 35,
  createdAt: VERSION,
  updatedAt: VERSION,
});

describe("usePayHours remove", () => {
  beforeEach(() => {
    apiFetch.mockReset();
    revalidate.mockReset();
  });

  it("a stretch already gone (404) counts as removed: log and profile read again, no failure", async () => {
    // Another device removed "a"; the server still holds "b".
    apiFetch
      .mockResolvedValueOnce({ entries: [entry("a"), entry("b")], loggedHoursAWeek: 35 })
      .mockRejectedValueOnce(new BackendError("not-found", "/user-profile/pay-hours/a", 404))
      .mockResolvedValueOnce({ entries: [entry("b")], loggedHoursAWeek: 35 });
    const { result } = renderHook(() => usePayHours());
    await waitFor(() => expect(result.current.list?.entries).toHaveLength(2));
    await act(async () => {
      await result.current.remove("a");
    });
    expect(apiFetch).toHaveBeenNthCalledWith(2, "/user-profile/pay-hours/a", {
      method: "DELETE",
      schema: PayHoursChangeResponse,
    });
    expect(apiFetch).toHaveBeenNthCalledWith(3, "/user-profile/pay-hours", {
      schema: PayHoursListResponse,
    });
    await waitFor(() => expect(result.current.list?.entries.map((e) => e.id)).toEqual(["b"]));
    expect(revalidate).toHaveBeenCalledTimes(1);
  });

  it("any other failure is reported, and the log is read again", async () => {
    apiFetch
      .mockResolvedValueOnce({ entries: [entry("a")], loggedHoursAWeek: 35 })
      .mockRejectedValueOnce(new BackendError("server", "/user-profile/pay-hours/a", 500))
      .mockResolvedValueOnce({ entries: [entry("a")], loggedHoursAWeek: 35 });
    const { result } = renderHook(() => usePayHours());
    await waitFor(() => expect(result.current.list).not.toBeNull());
    await act(async () => {
      await expect(result.current.remove("a")).rejects.toThrow(
        "Those hours were not removed. Try again.",
      );
    });
    expect(apiFetch).toHaveBeenCalledTimes(3);
    expect(revalidate).not.toHaveBeenCalled();
  });
});
