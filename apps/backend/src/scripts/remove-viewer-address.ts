import "reflect-metadata";
import { createInterface } from "node:readline/promises";
import { DataSource } from "typeorm";
import { cliDataSourceOptions } from "../data-source.options";
import { removeViewerAddress } from "../modules/privacy/view-access-leave";

/**
 * Removes the email address of somebody given view-only access, when they email us to ask (runbook:
 * docs/runbooks/support-and-feedback.md). It ends their access. Needs the backend's DATABASE_URL and
 * name encryption variables. The address is asked for, not passed as an argument, so that it stays
 * out of the shell's history. Prints counts only. Safe to run again.
 *
 *   bun run --cwd apps/backend view-access:remove-address
 *   (in the image: bun dist/scripts/remove-viewer-address.js)
 */
async function main(): Promise<void> {
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  const address = (await prompt.question("Email address to remove: ")).trim();
  prompt.close();
  if (!address.includes("@")) {
    throw new TypeError("not an email address");
  }
  const ds = new DataSource({ ...cliDataSourceOptions(process.env), migrations: [] });
  await ds.initialize();
  try {
    const { linksDeleted, accessCleared } = await ds.transaction((m) =>
      removeViewerAddress(m, address),
    );
    // oxlint-disable-next-line eslint/no-console -- CLI script: the counts are its output.
    console.log(
      `Unopened links deleted: ${linksDeleted}. Access ended and cleared: ${accessCleared}.`,
    );
  } finally {
    await ds.destroy();
  }
}

/** The backend compiles to CommonJS, which has no top-level await, so the entry point is a plain call. */
function run(): void {
  main().catch((error: unknown) => {
    // The name only: a connection error can carry the URL, and the address is never printed.
    const name = error instanceof Error ? error.name : "error";
    // oxlint-disable-next-line eslint/no-console -- CLI script: stderr is its error channel.
    console.error(`Address removal failed (${name}). Nothing was changed: run it again.`);
    process.exit(1);
  });
}

run();
