import { execFileSync } from "node:child_process";
import { relative } from "node:path";
import type {
  ReportedHookContext,
  Reporter,
  TestCase,
  TestModule,
  TestSpecification,
} from "vite-plus/test/node";

/** A single test may not take longer than this in CI, whatever limit it sets itself. */
const DEFAULT_STUCK_AFTER_MS = 5 * 60_000;
const DEFAULT_CHECK_EVERY_MS = 5000;
const LOW_MEMORY_BYTES = 512 * 1024 * 1024;
/** One low sample can be a passing dip. */
const LOW_SAMPLES_TO_END = 3;
/** More files than this not started is a run cut short, and their names say nothing. */
const MAX_UNSTARTED_NAMED = 10;

interface RunningFile {
  startedAt: number;
  progressedAt: number;
}

/** When to end a run. Progress is a test, hook or file starting or finishing. */
export class RunWatch {
  private readonly running = new Map<string, RunningFile>();
  private readonly unstarted = new Set<string>();
  private lastChange: number;
  private lastCheck: number;
  private lowSamples = 0;

  constructor(
    now: number,
    private readonly stuckAfterMs = DEFAULT_STUCK_AFTER_MS,
    private readonly checkEveryMs = DEFAULT_CHECK_EVERY_MS,
  ) {
    this.lastChange = now;
    this.lastCheck = now;
  }

  /** The files the run is to run. One that never starts is named when the run ends. */
  planned(files: Iterable<string>, now: number): void {
    this.lastChange = now;
    for (const file of files) {
      this.unstarted.add(file);
    }
  }

  progressed(file: string, now: number): void {
    this.lastChange = now;
    this.unstarted.delete(file);
    const known = this.running.get(file);
    this.running.set(file, { startedAt: known?.startedAt ?? now, progressedAt: now });
  }

  ended(file: string, now: number): void {
    this.lastChange = now;
    this.running.delete(file);
    this.unstarted.delete(file);
  }

  /** Why the run should end now, naming the files running, the most silent first; or null. */
  check(now: number, freeBytes: number): string | null {
    // A check this late means this process was itself blocked, so its events are late too: they
    // are still queued behind this check, and the files get a fresh start.
    if (now - this.lastCheck > this.checkEveryMs * 4) {
      this.lastChange = now;
      for (const file of this.running.values()) {
        file.progressedAt = now;
      }
    }
    this.lastCheck = now;

    this.lowSamples = freeBytes < LOW_MEMORY_BYTES ? this.lowSamples + 1 : 0;
    if (this.lowSamples >= LOW_SAMPLES_TO_END) {
      return this.report(`only ${Math.round(freeBytes / 1024 / 1024)} MB of memory is left`, now);
    }
    const silentSince = [...this.running.values()].map((file) => file.progressedAt);
    if (now - Math.min(this.lastChange, ...silentSince) >= this.stuckAfterMs) {
      return this.report(`no progress for ${this.stuckAfterMs / 1000} s`, now);
    }
    return null;
  }

  private report(reason: string, now: number): string {
    const seconds = (since: number) => `${Math.round((now - since) / 1000)} s`;
    const files = [...this.running]
      .toSorted(([, a], [, b]) => a.progressedAt - b.progressedAt)
      .map(
        ([name, file]) =>
          `  ${name}: silent for ${seconds(file.progressedAt)}, running for ${seconds(file.startedAt)}`,
      );
    return [
      `Test run ended: ${reason}. Files running, the most silent first:`,
      ...(files.length === 0 ? ["  (none)"] : files),
      ...this.unstartedLines(),
    ].join("\n");
  }

  /**
   * A browser page is given a file before the file is reported as queued, so a page that stops
   * in between holds a file no event ever named (the Storybook run of 23 December 2026).
   */
  private unstartedLines(): Array<string> {
    if (this.unstarted.size === 0) {
      return [];
    }
    const names = [...this.unstarted].slice(0, MAX_UNSTARTED_NAMED).map((name) => `  ${name}`);
    const rest = this.unstarted.size - names.length;
    return [
      "Files never reported as started (a stuck browser page may hold one):",
      ...names,
      ...(rest > 0 ? [`  and ${rest} more`] : []),
    ];
  }
}

/** Each process's CPU and memory: a spinning worker, a waiting one and a leaking one look different. */
function processes(): string {
  try {
    return execFileSync("ps", ["-eo", "pid,ppid,stat,pcpu,rss,etimes,comm", "--sort=-rss"], {
      encoding: "utf8",
      timeout: 5000,
    })
      .split("\n")
      .slice(0, 15)
      .join("\n");
  } catch {
    return "(no process list)";
  }
}

/**
 * Ends a CI test run that has stopped making progress, naming the files that were running.
 *
 * Vitest puts a limit on each test, but it cannot fire while a file blocks its own thread. The run
 * then waits until GitHub cancels the job. On 23 December 2026 one web run went that way: 25
 * minutes, no log, no file name.
 *
 * Two limits. It runs in Vitest's main process, so if that process is blocked for good only the
 * CI step's own time limit ends the run. And Vitest reports no end for a file whose worker
 * crashed, so such a file can be named here as well as in Vitest's own crash error.
 */
export default class StuckFileReporter implements Reporter {
  private readonly checkEveryMs: number;
  private readonly watch: RunWatch;

  constructor(options: { stuckAfterMs?: number; checkEveryMs?: number } = {}) {
    this.checkEveryMs = options.checkEveryMs ?? DEFAULT_CHECK_EVERY_MS;
    this.watch = new RunWatch(Date.now(), options.stuckAfterMs, this.checkEveryMs);
  }

  onInit(): void {
    // unref: this check never keeps a finished run alive.
    setInterval(() => {
      const reason = this.watch.check(Date.now(), process.availableMemory());
      if (reason !== null) {
        process.exitCode = 1;
        process.stderr.write(`\n${reason}\n\n${processes()}\n`, () => process.exit(1));
        // If the write never reports back.
        setTimeout(() => process.exit(1), 2000);
      }
    }, this.checkEveryMs).unref();
  }

  onTestRunStart(specifications: ReadonlyArray<TestSpecification>): void {
    this.watch.planned(
      // As Vitest makes a module's own relativeModuleId.
      specifications.map((spec) => relative(spec.project.config.root, spec.moduleId)),
      Date.now(),
    );
  }

  private progressed(file: TestModule): void {
    this.watch.progressed(file.relativeModuleId, Date.now());
  }

  /** Reported before the file is imported, so a hang while importing is named too. */
  onTestModuleQueued(file: TestModule): void {
    this.progressed(file);
  }

  onTestModuleCollected(file: TestModule): void {
    this.progressed(file);
  }

  onTestCaseReady(test: TestCase): void {
    this.progressed(test.module);
  }

  onTestCaseResult(test: TestCase): void {
    this.progressed(test.module);
  }

  onHookStart(hook: ReportedHookContext): void {
    this.progressed(hook.entity.type === "module" ? hook.entity : hook.entity.module);
  }

  onHookEnd(hook: ReportedHookContext): void {
    this.progressed(hook.entity.type === "module" ? hook.entity : hook.entity.module);
  }

  onTestModuleEnd(file: TestModule): void {
    this.watch.ended(file.relativeModuleId, Date.now());
  }
}
