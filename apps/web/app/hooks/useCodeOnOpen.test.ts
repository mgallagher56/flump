import { renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vite-plus/test";
import { useCodeOnOpen } from "./useCodeOnOpen";

it("fetches nothing until it is opened, or asked for ahead", async () => {
  const load = vi.fn(async () => "grid");
  const onFailed = vi.fn();
  const { result, rerender } = renderHook((props) => useCodeOnOpen(load, { ...props, onFailed }), {
    initialProps: { open: false, ahead: false },
  });
  expect(load).not.toHaveBeenCalled();
  rerender({ open: false, ahead: true });
  await waitFor(() => expect(result.current).toBe("grid"));
  rerender({ open: true, ahead: true });
  expect(load).toHaveBeenCalledTimes(1);
});

it("a failed download closes it, and the next press asks again", async () => {
  const load = vi.fn(async () => "grid").mockRejectedValueOnce(new Error("offline"));
  const onFailed = vi.fn();
  const { result, rerender } = renderHook(({ open }) => useCodeOnOpen(load, { open, onFailed }), {
    initialProps: { open: true },
  });
  await waitFor(() => expect(onFailed).toHaveBeenCalledTimes(1));
  expect(result.current).toBeNull();
  rerender({ open: false });
  rerender({ open: true });
  await waitFor(() => expect(result.current).toBe("grid"));
});
