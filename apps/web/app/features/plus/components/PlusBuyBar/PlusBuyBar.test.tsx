import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { PlusBuyBar } from "./PlusBuyBar";

type Seen = (entries: Array<{ isIntersecting: boolean; target: Element }>) => void;
let see: Seen = () => undefined;
const disconnect = vi.fn();

class Observer {
  constructor(callback: Seen) {
    see = callback;
  }
  observe = vi.fn();
  disconnect = disconnect;
}

const show = () => {
  vi.stubGlobal("IntersectionObserver", Observer);
  return render(
    <>
      <div data-testid="top" id="top" />
      <div data-testid="form" id="form" />
      <PlusBuyBar offeredBy={["top", "form"]} />
    </>,
  );
};
const scroll = (seen: Record<"top" | "form", boolean>) =>
  act(() =>
    see(
      Object.entries(seen).map(([id, isIntersecting]) => ({
        isIntersecting,
        target: screen.getByTestId(id),
      })),
    ),
  );

afterEach(() => vi.unstubAllGlobals());

describe("<PlusBuyBar />", () => {
  it("shows only while no part of the page that offers Plus itself is in view", () => {
    show();
    expect(screen.queryByTestId("plus-buy-bar")).toBeNull();
    scroll({ top: true, form: false });
    expect(screen.queryByTestId("plus-buy-bar")).toBeNull();
    scroll({ top: false, form: false });
    expect(screen.getByTestId("plus-buy-bar").textContent).toContain("From £4.99 a month");
    expect(screen.getByRole("link", { name: "Get Flump Plus" }).getAttribute("href")).toBe(
      "#plus-order",
    );
    scroll({ top: false, form: true });
    expect(screen.queryByTestId("plus-buy-bar")).toBeNull();
  });

  it("stops watching when the page closes", () => {
    show().unmount();
    expect(disconnect).toHaveBeenCalled();
  });
});
