import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { startTransition, useLayoutEffect } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { useFollowed, useWhenChanged } from "./useFollowed";

const Field = ({ saved }: { saved: number }) => {
  const [value, setValue] = useFollowed(saved);
  return <input aria-label="Amount" onBlur={() => setValue(value)} readOnly value={value} />;
};

describe("useFollowed", () => {
  it("keeps a typed value through other renders, and never draws it beside a new saved value", () => {
    const drawn: Array<string> = [];
    const start: { saved: number | null } = { saved: 100 };
    const { result, rerender } = renderHook(
      ({ saved }: { saved: number | null }) => {
        const state = useFollowed(saved);
        useLayoutEffect(() => {
          drawn.push(`${saved}: ${state[0]}`);
        });
        return state;
      },
      { initialProps: start },
    );
    act(() => result.current[1](250));
    rerender({ saved: 100 });
    rerender({ saved: 300 });
    rerender({ saved: null });
    rerender({ saved: 100 });
    expect(drawn).toEqual([
      "100: 100",
      "100: 250",
      "100: 250",
      "300: 300",
      "null: null",
      "100: 100",
    ]);
  });

  it("follows a value saved after a field was left unchanged", async () => {
    const { rerender } = render(<Field saved={4} />);
    const field = screen.getByLabelText<HTMLInputElement>("Amount");
    fireEvent.focus(field);
    fireEvent.blur(field);
    await act(async () => startTransition(() => rerender(<Field saved={5} />)));
    expect(field.value).toBe("5");
  });

  it("holds a function or not-a-number as a value, without calling it or looping", () => {
    const save = vi.fn();
    const { result } = renderHook(() => [useFollowed(save)[0], useFollowed(Number.NaN)[0]]);
    expect(result.current).toEqual([save, Number.NaN]);
    expect(save).not.toHaveBeenCalled();
  });
});

describe("useWhenChanged", () => {
  it("runs once for each change, and not on the first render", () => {
    const adjust = vi.fn();
    const { rerender } = renderHook(({ value }) => useWhenChanged(value, adjust), {
      initialProps: { value: "a" },
    });
    rerender({ value: "a" });
    expect(adjust).not.toHaveBeenCalled();
    rerender({ value: "b" });
    rerender({ value: "b" });
    expect(adjust).toHaveBeenCalledTimes(1);
  });

  it("runs on the first render when it already differs from the value to compare with", () => {
    const adjust = vi.fn();
    renderHook(() => useWhenChanged(true, adjust, false));
    expect(adjust).toHaveBeenCalledTimes(1);
  });
});
