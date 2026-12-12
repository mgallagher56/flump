import { testQueryClient } from "./fakeApi";
/**
 * Holding reads no screen observes (`holdReads.ts`): held, a read outlives the query client's
 * `gcTime`; released, it is dropped once that time passes again, as any read is.
 */
import { holdReads, keysWithData } from "./holdReads";

const PLAN = ["flump", "retirement-plan"];
const LOGS = ["flump", "work-logs"];
/** The query client's own default `gcTime`: 5 minutes. */
const GC_MS = 5 * 60_000;

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

describe("holdReads", () => {
  it("unheld, a read no screen observes is dropped after 5 minutes", () => {
    const queryClient = testQueryClient();
    queryClient.setQueryData(PLAN, { retirementAge: 65 });
    jest.advanceTimersByTime(GC_MS + 1);
    expect(queryClient.getQueryData(PLAN)).toBeUndefined();
  });

  it("held, it stays however long; released, it goes 5 minutes later", () => {
    const queryClient = testQueryClient();
    queryClient.setQueryData(PLAN, { retirementAge: 65 });
    const release = holdReads(queryClient, [PLAN]);
    jest.advanceTimersByTime(4 * GC_MS);
    expect(queryClient.getQueryData(PLAN)).toEqual({ retirementAge: 65 });
    release();
    jest.advanceTimersByTime(GC_MS - 1);
    expect(queryClient.getQueryData(PLAN)).toEqual({ retirementAge: 65 });
    jest.advanceTimersByTime(1);
    expect(queryClient.getQueryData(PLAN)).toBeUndefined();
  });

  it("a read held before it is put back is held once it is, and nothing is fetched", () => {
    const queryClient = testQueryClient();
    const queryFn = jest.fn(async () => ({ retirementAge: 70 }));
    queryClient.setQueryDefaults(LOGS, { queryFn });
    const release = holdReads(queryClient, [LOGS]);
    queryClient.setQueryData(LOGS, [{ id: "a" }]);
    jest.advanceTimersByTime(4 * GC_MS);
    expect(queryClient.getQueryData(LOGS)).toEqual([{ id: "a" }]);
    expect(queryFn).not.toHaveBeenCalled();
    release();
  });
});

describe("keysWithData", () => {
  it("names only the reads under the root that hold data", () => {
    const queryClient = testQueryClient();
    queryClient.setQueryData(PLAN, { retirementAge: 65 });
    queryClient.setQueryData(["other", "read"], 1);
    holdReads(queryClient, [LOGS]);
    expect(keysWithData(queryClient, ["flump"])).toEqual([PLAN]);
  });
});
