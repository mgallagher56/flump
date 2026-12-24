import { vi } from "vite-plus/test";
import type { Mock } from "vite-plus/test";
import { withManager } from "./with-manager";

interface ProfileRepositoryDouble {
  findOne: Mock<() => Promise<object | null>>;
  save: Mock<(row: object) => Promise<object>>;
}

/**
 * Gives a profile repository double the transaction a profile update runs in. A database reads the
 * same row again there, so the second read answers with the row the first one found or created,
 * where a `mockResolvedValueOnce` would have run out.
 */
export function withProfileManager(repo: ProfileRepositoryDouble): void {
  const lastRow = async () => {
    const found = repo.findOne.mock.settledResults.at(-1);
    const row = found?.type === "fulfilled" ? found.value : null;
    const saved = repo.save.mock.settledResults.at(-1);
    return row ?? (saved?.type === "fulfilled" ? saved.value : null);
  };
  withManager(repo, {
    Account: { find: vi.fn().mockResolvedValue([]), update: vi.fn() },
    PayHistoryEntry: { find: vi.fn().mockResolvedValue([]), insert: vi.fn() },
    UserProfile: {
      findOne: lastRow,
      findOneOrFail: lastRow,
      save: (row: object) => repo.save(row),
    },
  });
}
