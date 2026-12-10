import { act, renderHook } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { memorySectionOpenStore } from "../../device/sectionOpen";
import type { SectionOpenStore } from "../../device/sectionOpen";
import { SectionOpenProvider, useRememberedOpen } from "./SectionOpenProvider";

/** The store the next hook renders under: each test sets it through `within`. */
let wrapped: SectionOpenStore = memorySectionOpenStore();

function Within({ children }: { children: ReactNode }) {
  return <SectionOpenProvider store={wrapped}>{children}</SectionOpenProvider>;
}

const within = (store: SectionOpenStore) => {
  wrapped = store;
  return Within;
};

describe("useRememberedOpen", () => {
  it("is plain state outside a provider and without a name, and stores nothing", async () => {
    const outside = await renderHook(() => useRememberedOpen("a", false));
    await act(async () => outside.result.current[1](true));
    expect(outside.result.current[0]).toBe(true);

    const store = memorySectionOpenStore();
    const write = jest.spyOn(store, "write");
    const unnamed = await renderHook(() => useRememberedOpen(undefined, false), {
      wrapper: within(store),
    });
    await act(async () => unnamed.result.current[1](true));
    expect(unnamed.result.current[0]).toBe(true);
    expect(write).not.toHaveBeenCalled();
  });

  it.each([
    [false, undefined, false],
    [true, undefined, true],
    [false, true, true],
    [true, false, false],
  ])(
    "default %p with %p remembered starts %p, on the first frame",
    async (defaultOpen, kept, expected) => {
      const store = memorySectionOpenStore(kept === undefined ? {} : { a: kept });
      const { result } = await renderHook(() => useRememberedOpen("a", defaultOpen), {
        wrapper: within(store),
      });
      expect(result.current[0]).toBe(expected);
    },
  );

  it("remembers a press with the section's default, so a later mount starts there", async () => {
    const store = memorySectionOpenStore();
    const write = jest.spyOn(store, "write");
    const first = await renderHook(() => useRememberedOpen("a", false), {
      wrapper: within(store),
    });
    await act(async () => first.result.current[1](true));
    expect(write).toHaveBeenCalledWith("a", true, false);
    await first.unmount();
    const again = await renderHook(() => useRememberedOpen("a", false), {
      wrapper: within(store),
    });
    expect(again.result.current[0]).toBe(true);
  });

  it("does not remember an opening the person did not choose", async () => {
    const store = memorySectionOpenStore();
    const { result } = await renderHook(() => useRememberedOpen("a", false), {
      wrapper: within(store),
    });
    await act(async () => result.current[1](true, false));
    expect(result.current[0]).toBe(true);
    expect(store.read("a")).toBeUndefined();
  });

  it("reads the default once, so a later default change does not flip what is shown or kept", async () => {
    const store = memorySectionOpenStore();
    const { result, rerender } = await renderHook(
      ({ open }: { open: boolean }) => useRememberedOpen("a", open),
      { wrapper: within(store), initialProps: { open: false } },
    );
    await rerender({ open: true });
    expect(result.current[0]).toBe(false);
    await act(async () => result.current[1](true));
    expect(store.read("a")).toBe(true);
  });

  it("a new name reads its own state", async () => {
    const store = memorySectionOpenStore({ a: true });
    const { result, rerender } = await renderHook(
      ({ name }: { name: string }) => useRememberedOpen(name, false),
      { wrapper: within(store), initialProps: { name: "a" } },
    );
    expect(result.current[0]).toBe(true);
    await rerender({ name: "b" });
    expect(result.current[0]).toBe(false);
  });
});
