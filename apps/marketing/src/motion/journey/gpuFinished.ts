/** How often the graphics side is asked whether it has finished, in milliseconds. */
const ASK_EVERY_MS = 50;

type FencedContext = Pick<
  WebGL2RenderingContext,
  | "SIGNALED"
  | "SYNC_GPU_COMMANDS_COMPLETE"
  | "SYNC_STATUS"
  | "deleteSync"
  | "fenceSync"
  | "flush"
  | "getSyncParameter"
  | "isContextLost"
>;

/**
 * Resolves true once everything drawn so far has been drawn. A draw call returns as soon as it is
 * queued; the first one also leaves the graphics side building what the shaders need, which takes
 * seconds on a slow device, and any frame asked for meanwhile holds the whole page until it is
 * done. Asks between tasks, so the page stays free. False when `stopped` or the context is lost.
 */
export async function gpuFinished(
  gl: FencedContext | WebGLRenderingContext,
  stopped: () => boolean,
): Promise<boolean> {
  // WebGL 1 has no fences, so it cannot say: carry on as if it were done.
  if (!("fenceSync" in gl)) {
    return true;
  }
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  while (!stopped() && !gl.isContextLost()) {
    // The browser may refuse a fence too.
    if (!fence || gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.SIGNALED) {
      gl.deleteSync(fence);
      return true;
    }
    await new Promise((resolve) => {
      setTimeout(resolve, ASK_EVERY_MS);
    });
  }
  return false;
}
