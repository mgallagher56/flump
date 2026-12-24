import type { FeatureKey } from "@flump/api-contract";
import type { ExampleId } from "@flump/copy/example";
import { exampleAnswers } from "./answers.js";

export interface ExampleFetchOptions {
  id: ExampleId;
  /** The areas open to everyone. */
  open: ReadonlyArray<FeatureKey>;
  now: () => Date;
  /** Something tried to save: the app says it is an example. */
  onSave: () => void;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const refusal = (status: number, code: string, message: string) =>
  json(status, { error: { code, message } });

const VERSION = "/v1";

/** The part of an address the answers are kept by: after the version, without query or fragment. */
function pathOf(url: string): string {
  const [address = ""] = url.split(/[?#]/, 1);
  const start = address.indexOf(`${VERSION}/`);
  return start === -1 ? "" : address.slice(start + VERSION.length);
}

/**
 * A `fetch` that answers from an example's own figures and has no way to reach a network, so the
 * API client given it can neither read nor change a real account. Every write is refused.
 */
export function createExampleFetch({ id, open, now, onSave }: ExampleFetchOptions): typeof fetch {
  const answers = exampleAnswers(id, { now: now(), open });
  return async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    const method = init?.method ?? (input instanceof Request ? input.method : "GET");
    if (method.toUpperCase() !== "GET") {
      onSave();
      return refusal(403, "example_read_only", "Example figures cannot be changed");
    }
    const path = pathOf(url);
    const body = answers.get(path);
    return body === undefined
      ? refusal(404, "not_found", "The example has nothing here")
      : json(200, body);
  };
}
