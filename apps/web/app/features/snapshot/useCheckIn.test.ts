import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { CHECK_IN_ACCOUNTS, CHECK_IN_DETAILS } from "./fixtures";
import type { AccountDetailInput } from "./snapshotModel";
import { useCheckIn } from "./useCheckIn";
import type { SaveSnapshotArgs } from "./useSaveSnapshot";

const [everyday, isa, mortgage, card] = CHECK_IN_ACCOUNTS.map((a) => a.id) as [
  string,
  string,
  string,
  string,
];

const setup = (
  opts: { details?: Array<AccountDetailInput>; ok?: Array<boolean>; checkedIn?: boolean } = {},
) => {
  const results = [...(opts.ok ?? [])];
  const onSave = vi.fn(async (_args: SaveSnapshotArgs) => results.shift() ?? true);
  const hook = renderHook(
    ({ open }) =>
      useCheckIn({
        accounts: CHECK_IN_ACCOUNTS,
        accountDetails: opts.details ?? CHECK_IN_DETAILS,
        month: "2026-11",
        open,
        onSave,
        checkedIn: opts.checkedIn,
      }),
    { initialProps: { open: true } },
  );
  return { ...hook, onSave };
};

describe("useCheckIn", () => {
  it("orders steps by how often they change and starts at the first", () => {
    const { result } = setup();
    expect(result.current.steps.map((s) => s.accountId)).toEqual([everyday, card, isa, mortgage]);
    expect(result.current.index).toBe(0);
    expect(result.current.finished).toBe(false);
  });

  it("saves each confirmed step at once, quietly, with one PUT", async () => {
    const { result, onSave } = setup();
    const step = result.current.steps[0];
    if (!step) {
      throw new Error("no step");
    }
    let ok = false;
    await act(async () => {
      ok = await result.current.confirm(step, { kind: "update", value: 3412.5 });
    });
    expect(ok).toBe(true);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0]?.[0]).toEqual({
      month: "2026-11",
      // checkIn: the save starts the month's check-in, so Home can say "Continue check-in" (CH-3).
      payload: {
        values: [{ accountId: everyday, value: 3412.5, source: "manual" }],
        checkIn: true,
      },
      saved: 1,
      skipped: 0,
      quiet: true,
    });
    expect(result.current.isDone(everyday)).toBe(true);
    expect(result.current.figure(everyday)).toMatchObject({ value: 3412.5, source: "manual" });
    expect(result.current.takeDirty()).toBe(true);
    expect(result.current.takeDirty()).toBe(false);
  });

  it("keeps a failed step open with its error, and saves it on retry", async () => {
    const { result, onSave } = setup({ ok: [false, true] });
    const step = result.current.steps[0];
    if (!step) {
      throw new Error("no step");
    }
    await act(async () => {
      await result.current.confirm(step, { kind: "noChange" });
    });
    expect(result.current.hasError(everyday)).toBe(true);
    expect(result.current.isDone(everyday)).toBe(false);
    expect(result.current.takeDirty()).toBe(false);
    await act(async () => {
      await result.current.retry(step);
    });
    expect(onSave).toHaveBeenCalledTimes(2);
    expect(result.current.hasError(everyday)).toBe(false);
    expect(result.current.figure(everyday)).toMatchObject({ value: 3360, source: "confirmed" });
  });

  it("resumes at the first account with nothing recorded this month", () => {
    const { result } = setup({
      details: [
        ...CHECK_IN_DETAILS,
        { accountId: everyday, year: 2026, month: 11, value: 3400 },
        { accountId: card, year: 2026, month: 11, value: -640 },
      ],
    });
    expect(result.current.index).toBe(2);
    expect(result.current.isDone(everyday)).toBe(true);
    expect(result.current.nextOpen(0)).toBe(2);
  });

  it("shows the summary once the last open step is saved, and counts the check-in as done", async () => {
    const track = vi.fn();
    Object.assign(window, { umami: { track } });
    const { result } = setup({
      details: [
        ...CHECK_IN_DETAILS,
        { accountId: everyday, year: 2026, month: 11, value: 3400 },
        { accountId: card, year: 2026, month: 11, value: -640 },
        { accountId: isa, year: 2026, month: 11, value: 14_200 },
      ],
    });
    const m = result.current.steps[3];
    if (!m) {
      throw new Error("no step");
    }
    await act(async () => {
      await result.current.confirm(m, { kind: "keepCalculated" });
    });
    await waitFor(() => expect(result.current.finished).toBe(true));
    expect(track.mock.calls).toEqual([["check-in-done"]]);
    Reflect.deleteProperty(window, "umami");
  });

  it("opens on the summary only when the month is checked in, not on rows alone (slice 4, CH-3)", () => {
    const all = CHECK_IN_ACCOUNTS.map((a) => ({
      accountId: a.id,
      year: 2026,
      month: 11,
      value: 1,
    }));
    // Every account has a row this month, but no check-in was finished: the steps open.
    expect(setup({ details: [...CHECK_IN_DETAILS, ...all] }).result.current.finished).toBe(false);
    const track = vi.fn();
    Object.assign(window, { umami: { track } });
    const { result } = setup({ details: [...CHECK_IN_DETAILS, ...all], checkedIn: true });
    expect(result.current.finished).toBe(true);
    // Opening a month already checked in is not a new check-in.
    expect(track).not.toHaveBeenCalled();
    Reflect.deleteProperty(window, "umami");
    act(() => result.current.reopen());
    expect(result.current.finished).toBe(false);
  });
});
