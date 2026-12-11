import type { QueryClient, QueryKey, Updater } from "@tanstack/react-query";

/**
 * Writes a save's answer into a cached read, so every screen reading it follows at once.
 *
 * A read of the same key still in flight when the answer arrives may have read the server before
 * the save landed. Left alone, it lands after the answer and puts the old value back: a saved edit
 * seemed to undo itself until the next read (10 Dec 2026). So that read is cancelled first, the
 * answer is written, and the read is sent again, now after the save, so nothing it would have
 * brought from elsewhere is lost. With no read in flight, nothing is read again.
 */
export async function writeAnswer<T>(
  queryClient: QueryClient,
  queryKey: QueryKey,
  updater: Updater<T | undefined, T | undefined>,
): Promise<void> {
  const reading = queryClient.isFetching({ queryKey, exact: true }) > 0;
  if (reading) {
    await queryClient.cancelQueries({ queryKey, exact: true }).catch(() => undefined);
  }
  queryClient.setQueryData<T>(queryKey, updater);
  if (reading) {
    // Not awaited: the save has ended, and the screen shows its answer while this reads.
    queryClient.invalidateQueries({ queryKey, exact: true }).catch(() => undefined);
  }
}
