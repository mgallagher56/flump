/**
 * Forced colours in story tests. Chromatic is off, so its `chromatic.forcedColors` parameter turns
 * nothing on. A story that must render in forced colours sets `parameters: { forcedColors:
 * "active" }` instead: before each story renders, the web app's Storybook preview
 * (apps/web/.storybook/preview.tsx) asks the Storybook Vitest runner for forced colours on for
 * such a story and off for every other, since the runner's page carries the emulation from one
 * story and file to the next. The runner does it through Playwright's
 * `page.emulateMedia({ forcedColors })`, the `setForcedColours` browser command in
 * apps/web/vite.config.mts.
 *
 * In the Storybook UI there is no runner: turn forced colours on by hand (DevTools, Rendering,
 * "Emulate CSS media feature forced-colors") to see the forced branch of a play.
 *
 * Plain DOM code with no test-library imports, like the rest of `@repo/ui/testing`.
 */

export type ForcedColoursMode = "active" | "none";

interface RunnerCommands {
  setForcedColours: (mode: ForcedColoursMode) => Promise<void>;
}

/** Whether the runner's commands include setForcedColours (apps/web/vite.config.mts). */
const hasForcedColours = (commands: unknown): commands is RunnerCommands =>
  typeof commands === "object" &&
  commands !== null &&
  "setForcedColours" in commands &&
  typeof commands.setForcedColours === "function";

/** The runner's browser commands, or null outside the Storybook Vitest runner. */
async function runnerCommands(): Promise<RunnerCommands | null> {
  if (!("__vitest_browser__" in globalThis)) {
    return null;
  }
  try {
    const { commands } = await import("vite-plus/test/browser");
    return hasForcedColours(commands) ? commands : null;
  } catch {
    return null;
  }
}

/**
 * Sets the runner's forced colours emulation to `mode`, asking the runner only when the page is
 * not in that mode already. Returns true under the runner, false outside it (the Storybook UI),
 * where it does nothing.
 */
export async function emulateForcedColours(mode: ForcedColoursMode): Promise<boolean> {
  const commands = await runnerCommands();
  if (commands === null) {
    return false;
  }
  if (window.matchMedia("(forced-colors: active)").matches !== (mode === "active")) {
    await commands.setForcedColours(mode);
  }
  return true;
}

/**
 * Whether forced colours are on, for the play of a story that sets `forcedColors: "active"`.
 * Under the runner such a story always has them, so this throws if the emulation did not take,
 * rather than letting the play pass on its unforced branch. In the Storybook UI it reports what
 * the browser does.
 */
export async function forcedColoursOn(): Promise<boolean> {
  const on = window.matchMedia("(forced-colors: active)").matches;
  if (!on && (await runnerCommands()) !== null) {
    throw new Error(
      'The story sets forcedColors: "active", but the runner did not turn forced colours on',
    );
  }
  return on;
}
