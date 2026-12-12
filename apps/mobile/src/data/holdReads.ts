/**
 * Keeps cached reads in memory while nothing on screen observes them. TanStack Query drops a read
 * no screen observes once its `gcTime` (5 minutes by default) has passed, which online is right: a
 * page that opens later fetches it again. It is wrong in two cases, where the read cannot be
 * fetched again and the copy in memory is the only one:
 * - while the app is offline: the sealed reads are put back once per offline spell, so a read only
 *   one page observes (the retirement plan, the work log) would be dropped minutes later and that
 *   page would say Flump cannot be reached;
 * - while an edit waits in the outbox: the read holds the edit as shown, and with Flump not
 *   answering it could not be read again.
 *
 * A hold is one disabled observer per read: it never fetches, and while it is there the read is not
 * dropped. Releasing it starts the read's usual `gcTime` again, so memory is kept tidy once online.
 */
import { QueryObserver } from "@tanstack/react-query";
import type { QueryClient, QueryKey } from "@tanstack/react-query";

/** Holds each read in `keys` (those not yet in memory too, for when they are put back). */
export function holdReads(queryClient: QueryClient, keys: ReadonlyArray<QueryKey>): () => void {
  const releases = keys.map((queryKey) =>
    new QueryObserver(queryClient, { queryKey, enabled: false }).subscribe(() => undefined),
  );
  return () => {
    for (const release of releases) {
      release();
    }
  };
}

/** The key of every read under `root` that holds data now. */
export function keysWithData(queryClient: QueryClient, root: QueryKey): Array<QueryKey> {
  return queryClient
    .getQueryCache()
    .findAll({ queryKey: root })
    .filter((query) => query.state.data !== undefined)
    .map((query) => query.queryKey);
}
