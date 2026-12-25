import { renderHook } from "@testing-library/react";
import { expect, it, vi } from "vite-plus/test";

const fetchExampleParts = vi.hoisted(() => vi.fn(async () => ({})));
vi.mock("./fetchExampleParts", () => ({ fetchExampleParts }));

import { useExamplePartsEarly } from "./lazyExample";

it("fetches the bar and switch on the page to pick an example, and on no other", async () => {
  const { rerender } = renderHook(({ id }) => useExamplePartsEarly(id), {
    initialProps: { id: "routes/_index" },
  });
  await vi.dynamicImportSettled();
  expect(fetchExampleParts).not.toHaveBeenCalled();
  rerender({ id: "routes/example._index" });
  await vi.waitFor(() => expect(fetchExampleParts).toHaveBeenCalledOnce());
});
