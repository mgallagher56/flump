import { cimdHostOf } from "../../auth/mcp-oauth.config";

/** What the fetch of a client metadata document uses: the global fetch, or a test's stand-in. */
export type CimdFetch = (url: string, init: RequestInit) => Promise<Response>;

/** The most of a client metadata document read: a real one is well under 2 KB. */
export const CIMD_MAX_BYTES = 16_384;
/** How long the fetch may take before the connection is named by its host instead. */
export const CIMD_TIMEOUT_MS = 3000;
const MAX_NAME = 64;

/** The first `max` bytes of a body as text, or null when it is longer (never reads past `max`). */
async function readCapped(body: ReadableStream<Uint8Array> | null, max: number) {
  if (!body) {
    return null;
  }
  const reader = body.getReader();
  const chunks: Array<Uint8Array> = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    total += value.byteLength;
    if (total > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/** A display name from self-reported text: no control characters, one space at a time, capped. */
export function cleanClientName(raw: unknown): string | null {
  if (typeof raw !== "string") {
    return null;
  }
  const name = raw
    .replaceAll(/[\p{Cc}\p{Cf}]/gu, " ")
    .replaceAll(/\s+/g, " ")
    .trim()
    .slice(0, MAX_NAME)
    .trim();
  return name.length > 0 ? name : null;
}

/**
 * The `client_name` from a CIMD client's metadata document (its client id is the document's https
 * URL), read only when the id's host is on MCP_OAUTH_CLIENT_HOSTS. A server-side fetch of any URL a
 * client names would let anyone make Flump call an address of their choosing (SSRF), so with no
 * allow-list, or a host not on it, nothing is fetched and the caller names the connection by its
 * host. The fetch follows no redirect, gives up after CIMD_TIMEOUT_MS and reads at most
 * CIMD_MAX_BYTES, and the document must name the same client id. Never throws: any failure is null.
 */
export async function fetchCimdClientName(
  clientId: string,
  hosts: ReadonlySet<string> | null,
  fetchImpl: CimdFetch = fetch,
): Promise<string | null> {
  const host = cimdHostOf(clientId);
  if (!hosts || !host || !hosts.has(host)) {
    return null;
  }
  try {
    const res = await fetchImpl(clientId, {
      method: "GET",
      redirect: "error",
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(CIMD_TIMEOUT_MS),
    });
    if (!res.ok) {
      return null;
    }
    const text = await readCapped(res.body, CIMD_MAX_BYTES);
    if (text === null) {
      return null;
    }
    const doc: unknown = JSON.parse(text);
    if (typeof doc !== "object" || doc === null || !("client_id" in doc)) {
      return null;
    }
    if (doc.client_id !== clientId) {
      return null;
    }
    return "client_name" in doc ? cleanClientName(doc.client_name) : null;
  } catch {
    return null;
  }
}
