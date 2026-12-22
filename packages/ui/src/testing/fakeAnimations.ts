import { vi } from "vite-plus/test";

/** One recorded `element.animate()` call. */
export interface FakeAnimation {
  element: Element;
  keyframes: ReadonlyArray<Keyframe>;
  options: KeyframeAnimationOptions;
  playState: AnimationPlayState;
  /** How far through it is, 0 to 1, as `getComputedTiming()` reports it. */
  progress: number;
  /** Ends it, as the browser does. */
  finish: () => void;
  /** How often it was cancelled. */
  cancelled: number;
}

/**
 * Stands in for the Web Animations API, which the test DOM lacks: every call is recorded and
 * nothing moves. Call `restore` after the test.
 */
export function fakeAnimations(): { played: Array<FakeAnimation>; restore: () => void } {
  const played: Array<FakeAnimation> = [];
  const animate = vi.fn(function (
    this: Element,
    keyframes: ReadonlyArray<Keyframe>,
    options: KeyframeAnimationOptions,
  ) {
    const onFinish: Array<() => void> = [];
    const animation: FakeAnimation = {
      element: this,
      keyframes,
      options,
      playState: "running",
      progress: 0,
      cancelled: 0,
      finish: () => {
        animation.playState = "finished";
        animation.progress = 1;
        for (const listener of onFinish) {
          listener();
        }
      },
    };
    played.push(animation);
    return {
      get playState() {
        return animation.playState;
      },
      effect: { getComputedTiming: () => ({ progress: animation.progress }) },
      cancel: () => {
        animation.playState = "idle";
        animation.cancelled += 1;
      },
      addEventListener: (_type: string, listener: () => void) => onFinish.push(listener),
    };
  });
  Object.defineProperty(Element.prototype, "animate", { configurable: true, value: animate });
  return {
    played,
    restore: () => {
      Reflect.deleteProperty(Element.prototype, "animate");
    },
  };
}
