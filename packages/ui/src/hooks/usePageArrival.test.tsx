import { render, screen } from "@testing-library/react";
import { useRef } from "react";
import type { FC } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { fakeAnimations } from "../testing/fakeAnimations";
import { usePageArrival } from "./usePageArrival";

const App: FC<{ page: string | undefined; search?: string }> = ({ page, search }) => {
  const ref = useRef<HTMLElement>(null);
  usePageArrival(ref, page);
  return (
    <main ref={ref}>
      {page} {search}
    </main>
  );
};

let animations = fakeAnimations();

beforeEach(() => {
  animations = fakeAnimations();
});

afterEach(() => {
  animations.restore();
  document.documentElement.removeAttribute("data-motion");
});

describe("usePageArrival", () => {
  it("fades the next page in, on the page itself", () => {
    const { rerender } = render(<App page="home" />);
    expect(animations.played).toHaveLength(0);
    rerender(<App page="budget" />);
    expect(animations.played).toHaveLength(1);
    expect(animations.played[0]?.element).toBe(screen.getByRole("main"));
    expect(animations.played[0]?.keyframes).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    expect(animations.played[0]?.options.duration).toBe(200);
  });

  it("leaves the page alone when only its address changes", () => {
    const { rerender } = render(<App page="account" />);
    rerender(<App page="account" search="?month=2026-11" />);
    expect(animations.played).toHaveLength(0);
  });

  it("shows the next page at once with reduced motion", () => {
    document.documentElement.setAttribute("data-motion", "reduce");
    const { rerender } = render(<App page="home" />);
    rerender(<App page="budget" />);
    expect(animations.played).toHaveLength(0);
  });
});
