import { renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { onExampleRefusal, sayNotSaved } from "~/services/exampleRefusal";
import { InExample } from "~/testUtils/inExample";
import { useSaidNotSaved } from "./useExample";

afterEach(() => onExampleRefusal(null));

it("lets the button carry on in the signed-in app", () => {
  const listen = vi.fn();
  onExampleRefusal(listen);
  const { result } = renderHook(() => useSaidNotSaved());
  expect(result.current()).toBe(false);
  expect(listen).not.toHaveBeenCalled();
});

it("says nothing is saved in an example, and stops the button", () => {
  const listen = vi.fn();
  onExampleRefusal(listen);
  const { result } = renderHook(() => useSaidNotSaved(), {
    wrapper: InExample,
  });
  expect(result.current()).toBe(true);
  expect(listen).toHaveBeenCalledOnce();
});

it("says so late when the button came before the notice had loaded, and only once", () => {
  const { result } = renderHook(() => useSaidNotSaved(), { wrapper: InExample });
  expect(result.current()).toBe(true);
  const listen = vi.fn();
  onExampleRefusal(listen);
  expect(listen).toHaveBeenCalledOnce();
  onExampleRefusal(listen);
  expect(listen).toHaveBeenCalledOnce();
});

it("forgets a press nobody heard after ten seconds, so it never greets the next example", () => {
  vi.useFakeTimers();
  sayNotSaved();
  vi.advanceTimersByTime(10_000);
  const listen = vi.fn();
  onExampleRefusal(listen);
  expect(listen).not.toHaveBeenCalled();
  vi.useRealTimers();
});
