import { act, render } from "@testing-library/react-native";
import { useEffect } from "react";
import type { ReactNode } from "react";
import {
  PageActionsContext,
  usePageActionsRegistry,
  usePageActionsWithFocus,
  usePlusHeldWithFocus,
} from "./pageActions";
import type { PageAction, PageActionsHost, PageFocus } from "./pageActions";

/** A page's focus that the test drives, as a navigator screen's `navigation` gives it. */
function fakeFocus(focused: boolean) {
  const listeners = { focus: new Set<() => void>(), blur: new Set<() => void>() };
  let isFocused = focused;
  const focus: PageFocus = {
    isFocused: () => isFocused,
    addListener: (event, listener) => {
      listeners[event].add(listener);
      return () => listeners[event].delete(listener);
    },
  };
  const emit = (event: "focus" | "blur") => {
    isFocused = event === "focus";
    for (const listener of listeners[event]) {
      listener();
    }
  };
  return { focus, emit };
}

function Page({ actions, focus }: { actions: ReadonlyArray<PageAction>; focus?: PageFocus }) {
  usePageActionsWithFocus(actions, focus);
  return null;
}

function Task({ held, focus }: { held: boolean; focus?: PageFocus }) {
  usePlusHeldWithFocus(held, focus);
  return null;
}

/** The plus's host, as far as these tests need: a registry, told to the test after each render. */
function Host({
  onHost,
  children,
}: {
  onHost: (host: PageActionsHost) => void;
  children: ReactNode;
}) {
  const host = usePageActionsRegistry();
  useEffect(() => onHost(host), [onHost, host]);
  return (
    <PageActionsContext.Provider value={host.registry}>{children}</PageActionsContext.Provider>
  );
}

/** A host and what it holds. */
function setUp() {
  let latest: PageActionsHost | null = null;
  const onHost = (host: PageActionsHost) => {
    latest = host;
  };
  const host = (): PageActionsHost => {
    if (!latest) {
      throw new Error("No host rendered");
    }
    return latest;
  };
  return {
    host,
    held: () => host().actions.map((a) => a.label),
    hosted: (children: ReactNode) => <Host onHost={onHost}>{children}</Host>,
  };
}

/** Drawn before the page, so its effect is the first to run once a frame is drawn. */
function AfterDrawn({ onDrawn }: { onDrawn: () => void }) {
  useEffect(() => {
    onDrawn();
  }, [onDrawn]);
  return null;
}

const add = (onPress = jest.fn()): PageAction => ({ id: "add", label: "Add account", onPress });

describe("page actions", () => {
  it("reports before the page is drawn, so the plus comes in the same frame", async () => {
    const order: Array<string> = [];
    const registry = {
      set: () => order.push("reported"),
      clear: jest.fn(),
      hold: () => jest.fn(),
    };
    await render(
      <PageActionsContext.Provider value={registry}>
        <AfterDrawn onDrawn={() => order.push("drawn")} />
        <Page actions={[add()]} />
      </PageActionsContext.Provider>,
    );
    expect(order).toEqual(["reported", "drawn"]);
  });

  it("outside a navigator a page counts as focused and reports at once; leaving clears it", async () => {
    const { held, hosted } = setUp();
    const view = await render(hosted(<Page actions={[add()]} />));
    expect(held()).toEqual(["Add account"]);
    // The page leaves; the host stays.
    await view.rerender(hosted(null));
    expect(held()).toEqual([]);
  });

  it("a tab kept mounted reports on focus and clears on blur", async () => {
    const { held, hosted } = setUp();
    const tab = fakeFocus(false);
    await render(hosted(<Page actions={[add()]} focus={tab.focus} />));
    expect(held()).toEqual([]);
    await act(async () => tab.emit("focus"));
    expect(held()).toEqual(["Add account"]);
    await act(async () => tab.emit("blur"));
    expect(held()).toEqual([]);
  });

  it("a page's blur arriving after the next page's focus leaves the next page's actions", async () => {
    const { held, hosted } = setUp();
    const first = fakeFocus(true);
    const second = fakeFocus(false);
    await render(
      hosted(
        <>
          <Page actions={[add()]} focus={first.focus} />
          <Page
            actions={[{ id: "debt", label: "Add a debt", onPress: jest.fn() }]}
            focus={second.focus}
          />
        </>,
      ),
    );
    expect(held()).toEqual(["Add account"]);
    await act(async () => second.emit("focus"));
    await act(async () => first.emit("blur"));
    expect(held()).toEqual(["Add a debt"]);
  });

  it("a page's task takes the plus away while it shows and the page is focused", async () => {
    const { host, hosted } = setUp();
    const { focus, emit } = fakeFocus(false);
    const view = await render(hosted(<Task held focus={focus} />));
    expect(host().held).toBe(false);
    await act(async () => emit("focus"));
    expect(host().held).toBe(true);
    await act(async () => emit("blur"));
    expect(host().held).toBe(false);
    await act(async () => emit("focus"));
    await view.rerender(hosted(<Task held={false} focus={focus} />));
    expect(host().held).toBe(false);
    await view.rerender(hosted(<Task held focus={focus} />));
    await view.rerender(hosted(null));
    expect(host().held).toBe(false);
  });

  it("calls the page's latest handler, though the menu kept the first action", async () => {
    const { host, hosted } = setUp();
    const first = jest.fn();
    const latest = jest.fn();
    const view = await render(hosted(<Page actions={[add(first)]} />));
    await view.rerender(hosted(<Page actions={[add(latest)]} />));
    await act(async () => host().actions[0]?.onPress());
    expect(latest).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });

  it("a renamed or removed action reaches the menu", async () => {
    const { held, hosted } = setUp();
    const view = await render(hosted(<Page actions={[add()]} />));
    await view.rerender(hosted(<Page actions={[{ ...add(), label: "Add an account" }]} />));
    expect(held()).toEqual(["Add an account"]);
    await view.rerender(hosted(<Page actions={[]} />));
    expect(held()).toEqual([]);
  });
});
