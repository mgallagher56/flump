/**
 * Finds a database migration timestamp that two open pull requests both add.
 *
 * Each PR's own CI sees only its branch and main, so two PRs that each add a migration with the
 * same 13-digit timestamp both pass `migration-files.spec.ts`, then break main once both merge
 * (17 December 2026, twice). This check looks across the open PRs instead.
 */
export const MIGRATIONS_DIR = "apps/backend/src/migrations/";

const STAMP = /(\d{13})\.ts$/;

/** Timestamp to file name for the migration files in a list of changed paths. */
export function migrationStamps(paths: ReadonlyArray<string>): Map<string, string> {
  const stamps = new Map<string, string>();
  for (const path of paths) {
    if (!path.startsWith(MIGRATIONS_DIR) || path.endsWith(".spec.ts")) {
      continue;
    }
    const stamp = path.match(STAMP)?.[1];
    if (stamp !== undefined) {
      stamps.set(stamp, path.slice(MIGRATIONS_DIR.length));
    }
  }
  return stamps;
}

export interface OtherPr {
  readonly number: number;
  readonly paths: ReadonlyArray<string>;
}

/** One message per timestamp this PR adds that another open PR also adds under a different file. */
export function findClashes(
  ownPaths: ReadonlyArray<string>,
  others: ReadonlyArray<OtherPr>,
): Array<string> {
  const own = migrationStamps(ownPaths);
  const errors: Array<string> = [];
  for (const other of others) {
    for (const [stamp, file] of migrationStamps(other.paths)) {
      const mine = own.get(stamp);
      if (mine !== undefined && mine !== file) {
        errors.push(
          `${mine} and PR #${other.number}'s ${file} share the timestamp ${stamp}. Rename ${mine} to a later timestamp.`,
        );
      }
    }
  }
  return errors;
}
