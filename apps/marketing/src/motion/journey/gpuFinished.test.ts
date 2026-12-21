import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { gpuFinished } from "./gpuFinished";

const SIGNALED = 0x91_19 as const;
const UNSIGNALED = 0x91_18;

/** A context whose fence is passed once `state.done`. */
function fakeContext(state: { done: boolean; lost?: boolean }, fence: WebGLSync | null = {}) {
  return {
    SIGNALED,
    SYNC_GPU_COMMANDS_COMPLETE: 0x91_17 as const,
    SYNC_STATUS: 0x91_14 as const,
    deleteSync: vi.fn(),
    fenceSync: vi.fn(() => fence),
    flush: vi.fn(),
    getSyncParameter: vi.fn(() => (state.done ? SIGNALED : UNSIGNALED)),
    isContextLost: () => state.lost ?? false,
  };
}

describe("gpuFinished", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("waits until the graphics side has drawn everything, then lets the fence go", async () => {
    const state = { done: false };
    const gl = fakeContext(state);
    const settled = vi.fn();
    void gpuFinished(gl, () => false).then(settled);
    expect(gl.flush).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(5000);
    expect(settled).not.toHaveBeenCalled();
    state.done = true;
    await vi.advanceTimersByTimeAsync(50);
    expect(settled).toHaveBeenCalledWith(true);
    expect(gl.deleteSync).toHaveBeenCalledTimes(1);
  });

  it("gives up when the scene is let go or its context is lost", async () => {
    let stopped = false;
    const letGo = gpuFinished(fakeContext({ done: false }), () => stopped);
    stopped = true;
    await vi.advanceTimersByTimeAsync(50);
    await expect(letGo).resolves.toBe(false);

    const lost = { done: false, lost: false };
    const lostContext = gpuFinished(fakeContext(lost), () => false);
    lost.lost = true;
    await vi.advanceTimersByTimeAsync(50);
    await expect(lostContext).resolves.toBe(false);
  });

  it("carries on when the browser gives no fence", async () => {
    await expect(gpuFinished(fakeContext({ done: false }, null), () => false)).resolves.toBe(true);
  });
});
