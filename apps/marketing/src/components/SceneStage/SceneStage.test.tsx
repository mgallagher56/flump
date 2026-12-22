import type { ScenePower, StillReason } from "@repo/ui";
import { act, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { StillMotionProvider } from "../../context/StillMotionContext";
import { SceneStage } from "./SceneStage";
import type { SceneStartContext } from "./SceneStage";
import { stage } from "./SceneStage.styles";

const power = vi.hoisted(() => ({
  current: { mode: "still", reason: "pending", reportFps: () => {} } as unknown as ScenePower,
}));
const ambient = vi.hoisted(() => ({ running: true }));
const scene = vi.hoisted(() => ({
  start: vi.fn(),
  handle: { setRunning: vi.fn(), refreshColours: vi.fn(), dispose: vi.fn() },
}));

vi.mock("@repo/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@repo/ui")>()),
  useScenePower: () => power.current,
  // Reduced motion (the system or the header's "Reduce motion") is what stops the scene's frames.
  usePrefersReducedMotion: () => !ambient.running,
}));

const still = (reason: StillReason) =>
  ({ mode: "still", reason, reportFps: vi.fn() }) as unknown as ScenePower;
const live = () => ({ mode: "live", reason: null, reportFps: vi.fn() }) as unknown as ScenePower;

/** An IntersectionObserver that reports every element on screen at once. */
class OnScreenObserver {
  constructor(private readonly callback: IntersectionObserverCallback) {}
  observe(target: Element) {
    this.callback(
      [{ isIntersecting: true, target } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver,
    );
  }
  disconnect() {}
  unobserve() {}
}

const watchRef = createRef<HTMLDivElement>();
const onSceneChange = vi.fn();
const tree = () => (
  <div ref={watchRef}>
    <SceneStage onSceneChange={onSceneChange} start={scene.start} watchRef={watchRef}>
      <span data-testid="still-art" />
    </SceneStage>
  </div>
);

/** Puts every element's top `top` pixels down the window. */
const placeAt = (top: number) =>
  vi
    .spyOn(HTMLElement.prototype, "getBoundingClientRect")
    .mockReturnValue(new DOMRect(0, top, 100, 100));
const scroll = () => act(async () => void window.dispatchEvent(new Event("scroll")));

const startContext = () => scene.start.mock.calls[0]?.[0] as SceneStartContext;

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", OnScreenObserver);
  scene.start.mockResolvedValue(scene.handle);
  ambient.running = true;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("SceneStage", () => {
  it("never starts the scene on a still page (a story's rest state), even when live is allowed", async () => {
    power.current = live();
    render(<StillMotionProvider>{tree()}</StillMotionProvider>);
    await act(async () => {});
    const stage = screen.getByTestId("scene-stage");
    expect(stage.getAttribute("data-scene")).toBe("still");
    expect(stage.getAttribute("data-still-reason")).toBe("still-page");
    expect(scene.start).not.toHaveBeenCalled();
  });

  it("is the journey's full-screen layer by default and fills its band with fit band", () => {
    power.current = still("pending");
    const { rerender } = render(tree());
    const screenClass = screen.getByTestId("scene-stage").className;
    expect(screenClass).toContain(stage({ fit: "screen" }));
    rerender(
      <div ref={watchRef}>
        <SceneStage fit="band" start={scene.start} watchRef={watchRef}>
          <span />
        </SceneStage>
      </div>,
    );
    expect(screen.getByTestId("scene-stage").className).toContain(stage({ fit: "band" }));
    expect(stage({ fit: "band" })).not.toBe(stage({ fit: "screen" }));
  });

  it.each<StillReason>([
    "pending",
    "reduced-motion",
    "save-data",
    "low-memory",
    "few-cores",
    "no-webgl",
    "software-webgl",
    "slow-frames",
  ])(
    "shows the still and never starts the scene when the policy says still (%s)",
    async (reason) => {
      power.current = still(reason);
      render(tree());
      await act(async () => {});
      const stage = screen.getByTestId("scene-stage");
      expect(stage.getAttribute("data-scene")).toBe("still");
      expect(stage.getAttribute("data-still-reason")).toBe(reason);
      expect(stage.getAttribute("aria-hidden")).toBe("true");
      expect(screen.getByTestId("still-art")).toBeTruthy();
      expect(scene.start).not.toHaveBeenCalled();
      expect(stage.querySelector("canvas")).toBeNull();
    },
  );

  it("asks for the scene from a screen and a half by default, and from further with reach", async () => {
    const margins: Array<string | undefined> = [];
    class RecordingObserver extends OnScreenObserver {
      constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        super(callback);
        margins.push(options?.rootMargin);
      }
    }
    vi.stubGlobal("IntersectionObserver", RecordingObserver);
    power.current = live();
    const { unmount } = render(tree());
    await act(async () => {});
    unmount();
    render(
      <div ref={watchRef}>
        <SceneStage reach={3} start={scene.start} watchRef={watchRef}>
          <span />
        </SceneStage>
      </div>,
    );
    await act(async () => {});
    expect(margins).toEqual(["150% 0px 150% 0px", "300% 0px 300% 0px"]);
  });

  describe("a stage below the fold", () => {
    /** Each observer made, with its margin and a way to report the range on screen. */
    const observers: Array<{ margin: string | undefined; enter: () => void }> = [];

    beforeEach(() => {
      observers.length = 0;
      power.current = live();
      class ManualObserver extends OnScreenObserver {
        private readonly margin: string | undefined;
        constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
          super(callback);
          this.margin = options?.rootMargin;
        }
        override observe(target: Element) {
          observers.push({ margin: this.margin, enter: () => super.observe(target) });
        }
      }
      vi.stubGlobal("IntersectionObserver", ManualObserver);
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("watches its range only from the first scroll, once, and starts when the range is near", async () => {
      placeAt(window.innerHeight + 1);
      render(tree());
      await act(async () => {});
      expect(observers).toHaveLength(0);

      await scroll();
      await scroll();
      expect(observers.map((o) => o.margin)).toEqual(["150% 0px 150% 0px"]);
      expect(scene.start).not.toHaveBeenCalled();

      await act(async () => observers[0]?.enter());
      expect(scene.start).toHaveBeenCalledTimes(1);
    });

    it("does nothing on a scroll after it has gone", async () => {
      placeAt(window.innerHeight + 1);
      const removed = vi.spyOn(window, "removeEventListener");
      const { unmount } = render(tree());
      await act(async () => {});
      unmount();
      expect(removed.mock.calls.filter(([type]) => type === "scroll")).toHaveLength(1);
      await scroll();
      expect(observers).toHaveLength(0);
    });

    it("watches at once when its top is exactly on the fold", async () => {
      placeAt(window.innerHeight);
      render(tree());
      await act(async () => {});
      expect(observers).toHaveLength(1);
    });

    it("watches at once when it fills a band, however far down", async () => {
      placeAt(window.innerHeight + 200);
      render(
        <div ref={watchRef}>
          <SceneStage fit="band" start={scene.start} watchRef={watchRef}>
            <span />
          </SceneStage>
        </div>,
      );
      await act(async () => {});
      expect(observers).toHaveLength(1);
    });
  });

  it("starts the scene in the stage when live, and shows it once the first frame is drawn", async () => {
    power.current = live();
    render(tree());
    await act(async () => {});
    expect(scene.start).toHaveBeenCalledTimes(1);
    const context = startContext();
    const stage = screen.getByTestId("scene-stage");
    expect(context.container).toBe(stage);
    expect(context.running).toBe(true);
    expect(stage.getAttribute("data-scene")).toBe("still");
    expect(onSceneChange).toHaveBeenLastCalledWith("still");
    act(() => context.onFirstFrame());
    expect(stage.getAttribute("data-scene")).toBe("live");
    expect(stage.hasAttribute("data-still-reason")).toBe(false);
    expect(onSceneChange).toHaveBeenLastCalledWith("live");
  });

  it("stops the scene's frames while reduced motion applies, and resumes them after", async () => {
    power.current = live();
    const { rerender } = render(tree());
    await act(async () => {});
    expect(scene.handle.setRunning).toHaveBeenLastCalledWith(true);
    ambient.running = false;
    rerender(tree());
    expect(scene.handle.setRunning).toHaveBeenLastCalledWith(false);
    ambient.running = true;
    rerender(tree());
    expect(scene.handle.setRunning).toHaveBeenLastCalledWith(true);
  });

  it("reports the frame rate to the policy, and falls back to the still when WebGL is lost", async () => {
    power.current = live();
    render(tree());
    await act(async () => {});
    const context = startContext();
    context.onVerdict({ kind: "too-slow", fps: 21 });
    expect(power.current.reportFps).toHaveBeenCalledWith(21);
    act(() => context.onLost());
    const stage = screen.getByTestId("scene-stage");
    expect(stage.getAttribute("data-scene")).toBe("still");
    expect(stage.getAttribute("data-still-reason")).toBe("failed");
    expect(scene.handle.dispose).toHaveBeenCalledTimes(1);
  });

  it("hands the scene a frame check that never counts frames from a hidden page", async () => {
    power.current = live();
    render(tree());
    await act(async () => {});
    const { frameCheck } = startContext();
    let hidden = true;
    vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
    // A background page at 5 fps for ten seconds: no verdict, so the scene never drops to still.
    const verdicts: Array<string> = [];
    for (let now = 0; now <= 10_000; now += 200) {
      const v = frameCheck.tick(now);
      if (v) {
        verdicts.push(v.kind);
      }
    }
    expect(verdicts).toEqual([]);
    // Shown again at 60 fps: after the one-second settle, the first window settles.
    hidden = false;
    for (let now = 10_000; now <= 13_500; now += 1000 / 60) {
      const v = frameCheck.tick(now);
      if (v) {
        verdicts.push(v.kind);
      }
    }
    expect(verdicts).toEqual(["settled"]);
    vi.restoreAllMocks();
  });

  it("keeps the still when the scene cannot be downloaded", async () => {
    power.current = live();
    scene.start.mockRejectedValueOnce(new Error("offline"));
    render(tree());
    await act(async () => {});
    expect(screen.getByTestId("scene-stage").getAttribute("data-still-reason")).toBe("failed");
  });
});
