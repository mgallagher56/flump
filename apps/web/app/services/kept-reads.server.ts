import { createHash } from "node:crypto";

/** At most this many people's reads are kept; the oldest is dropped first. */
const MAX_KEPT = 2000;

/**
 * One small answer per session, reused by this server for `ttlMs`, for reads the root loader would
 * otherwise repeat on every page change. Kept under a hash of the access token, so an answer is
 * only ever reused for the session it was read for and the token itself is not kept.
 */
export class KeptReads<T> {
  private readonly kept = new Map<string, { at: number; value: T }>();

  constructor(private readonly ttlMs: number) {}

  private static keyOf(accessToken: string): string {
    return createHash("sha256").update(accessToken).digest("base64url");
  }

  /** The answer while it is fresh, or undefined. */
  get(accessToken: string, now: number): { value: T } | undefined {
    const hit = this.kept.get(KeptReads.keyOf(accessToken));
    return hit && now - hit.at < this.ttlMs ? hit : undefined;
  }

  set(accessToken: string, value: T, now: number): void {
    const key = KeptReads.keyOf(accessToken);
    this.kept.delete(key);
    this.kept.set(key, { at: now, value });
    if (this.kept.size > MAX_KEPT) {
      const oldest = this.kept.keys().next().value;
      if (oldest !== undefined) {
        this.kept.delete(oldest);
      }
    }
  }

  forget(accessToken: string): void {
    this.kept.delete(KeptReads.keyOf(accessToken));
  }

  clear(): void {
    this.kept.clear();
  }
}
