import { runUmamiRetentionOnce } from "./umami-retention.run";

/**
 * Umami's retention (umami-retention.ts) as a one-off command, for the first check before the
 * owner turns the schedule on, and for manual runs. The backend runs the same job daily once
 * UMAMI_DATABASE_URL is set; both share the advisory lock, so they never overlap.
 *
 *   UMAMI_DATABASE_URL=... bun run --cwd apps/backend retention:umami -- --dry-run
 *
 * --dry-run counts the rows past 25 months and deletes nothing. Without it, it deletes them.
 */
async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  const result = await runUmamiRetentionOnce(process.env, new Date(), { dryRun });
  if (!result) {
    // oxlint-disable-next-line eslint/no-console -- CLI job: stderr is its error channel.
    console.error("UMAMI_DATABASE_URL is not set: nothing to do.");
    process.exit(1);
  }
  for (const line of result.lines) {
    // oxlint-disable-next-line eslint/no-console -- CLI job: the report is its output.
    console.log(line);
  }
}

main().catch((error: unknown) => {
  // The error name only: a connection error can carry the URL, and secrets are never printed.
  const name = error instanceof Error ? error.name : "error";
  // oxlint-disable-next-line eslint/no-console -- CLI job: stderr is its error channel.
  console.error(`umami retention failed (${name}). Check UMAMI_DATABASE_URL and network access.`);
  process.exit(1);
});
