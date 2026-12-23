import { act, fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import type { FC } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { forgetDrawnCharts, useDrawOnce } from "./useDrawOnce";

let onScreen: (() => void) | undefined;
let report: ((...seen: Array<boolean>) => void) | undefined;
let threshold: number | undefined;

/** Reports the chart as on screen when the test calls `onScreen`. */
class FakeObserver {
  constructor(
    private readonly callback: (entries: Array<{ isIntersecting: boolean }>) => void,
    options?: { threshold?: number },
  ) {
    threshold = options?.threshold;
  }
  observe() {
    report = (...seen) => this.callback(seen.map((isIntersecting) => ({ isIntersecting })));
    onScreen = () => this.callback([{ isIntersecting: true }]);
  }
  disconnect() {
    onScreen = undefined;
  }
}

const Chart: FC<{ title?: string; enabled?: boolean }> = ({ title = "Pot", enabled }) => {
  const ref = useRef<HTMLDivElement>(null);
  const draw = useDrawOnce(ref, title, enabled);
  return (
    <div data-draw={draw} data-testid="chart" ref={ref}>
      <span>line</span>
    </div>
  );
};

const stage = () => screen.getByTestId("chart").getAttribute("data-draw");
const scrollTo = () => act(() => onScreen?.());

beforeEach(() => {
  forgetDrawnCharts();
  onScreen = undefined;
  vi.stubGlobal("IntersectionObserver", FakeObserver);
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute("data-motion");
});

describe("useDrawOnce", () => {
  it("waits off screen, draws when seen and is over once the marks have drawn", () => {
    render(<Chart />);
    expect(stage()).toBe("waiting");
    scrollTo();
    expect(stage()).toBe("drawing");
    fireEvent.animationEnd(screen.getByText("line"));
    expect(stage()).toBeNull();
  });

  it("does not draw again on a return in the same visit, or when its title changes", () => {
    const first = render(<Chart />);
    scrollTo();
    fireEvent.animationEnd(screen.getByText("line"));
    first.rerender(<Chart title="Pot in 6 years" />);
    expect(stage()).toBeNull();
    first.unmount();
    render(<Chart />);
    expect(stage()).toBeNull();
  });

  it("finishes at once when a slider moves part-way through", () => {
    render(
      <>
        <Chart />
        <input aria-label="Years" type="range" />
      </>,
    );
    scrollTo();
    fireEvent.input(screen.getByLabelText("Years"), { target: { value: "60" } });
    expect(stage()).toBeNull();
  });

  it("keeps waiting for a chart further down while a field above it changes", () => {
    render(
      <>
        <Chart />
        <input aria-label="Years" type="range" />
      </>,
    );
    fireEvent.input(screen.getByLabelText("Years"), { target: { value: "60" } });
    expect(stage()).toBe("waiting");
  });

  it("is drawn from the start with reduced motion, and stops when it is asked for part-way", async () => {
    render(<Chart />);
    scrollTo();
    await act(async () => {
      document.documentElement.setAttribute("data-motion", "reduce");
      await Promise.resolve();
    });
    expect(stage()).toBeNull();
    render(<Chart title="Another" />);
    expect(screen.getAllByTestId("chart")[1]?.getAttribute("data-draw")).toBeNull();
  });

  it("is drawn still on a server-rendered first load", () => {
    const container = document.createElement("div");
    container.innerHTML = renderToString(<Chart />);
    document.body.append(container);
    render(<Chart />, { container, hydrate: true });
    expect(stage()).toBeNull();
  });

  it("does nothing while there is no chart to draw", () => {
    const { rerender } = render(<Chart enabled={false} />);
    expect(stage()).toBeNull();
    rerender(<Chart enabled />);
    expect(stage()).toBe("waiting");
  });
});

describe("useDrawOnce, when it is seen", () => {
  it("waits for a quarter of the chart to be on screen", () => {
    render(<Chart />);
    expect(threshold).toBe(0.25);
    act(() => report?.(false));
    expect(stage()).toBe("waiting");
  });

  it("draws when the latest of several reports has it on screen", () => {
    render(<Chart />);
    act(() => report?.(false, true));
    expect(stage()).toBe("drawing");
  });

  it("stops watching once seen, and once the page is left", () => {
    const { unmount } = render(<Chart />);
    scrollTo();
    expect(onScreen).toBeUndefined();
    unmount();
    const unseen = render(<Chart title="Another" />);
    expect(onScreen).toBeDefined();
    unseen.unmount();
    expect(onScreen).toBeUndefined();
  });

  it("stays drawn when a late report comes after the draw is over", () => {
    render(<Chart />);
    const late = report;
    scrollTo();
    fireEvent.animationEnd(screen.getByText("line"));
    act(() => late?.(true));
    expect(stage()).toBeNull();
  });

  it("is drawn from the start in a browser that cannot watch the screen", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    render(<Chart />);
    expect(stage()).toBeNull();
  });

  it("does not draw when reduced motion is turned off after the chart was shown", async () => {
    document.documentElement.setAttribute("data-motion", "reduce");
    render(<Chart />);
    await act(async () => {
      document.documentElement.removeAttribute("data-motion");
      await Promise.resolve();
    });
    expect(stage()).toBeNull();
  });

  it("finishes the draw for a field that keeps its input event to itself", () => {
    render(
      <>
        <Chart />
        <input aria-label="Years" type="range" />
      </>,
    );
    scrollTo();
    const years = screen.getByLabelText("Years");
    years.addEventListener("input", (event) => event.stopPropagation());
    fireEvent.input(years, { target: { value: "60" } });
    expect(stage()).toBeNull();
  });

  it("draws again on return when the page was left part-way, whatever happened since", () => {
    const { unmount } = render(<Chart />);
    scrollTo();
    const old = screen.getByTestId("chart");
    unmount();
    fireEvent.input(document.body);
    fireEvent.animationEnd(old);
    render(<Chart />);
    expect(stage()).toBe("waiting");
  });
});
