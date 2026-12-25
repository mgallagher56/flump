import { renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { onExampleRefusal } from "~/services/exampleRefusal";
import { ExampleContext, useSaidNotSaved } from "./useExample";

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
    wrapper: ({ children }) => (
      <ExampleContext.Provider value={{ id: "renting", offered: ["renting"] }}>
        {children}
      </ExampleContext.Provider>
    ),
  });
  expect(result.current()).toBe(true);
  expect(listen).toHaveBeenCalledOnce();
});
