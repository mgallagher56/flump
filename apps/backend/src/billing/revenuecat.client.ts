export const REVENUECAT_CLIENT = Symbol("REVENUECAT_CLIENT");

/** RevenueCat's REST API v2 (https://www.revenuecat.com/docs/api-v2). */
const REVENUECAT_API_URL = "https://api.revenuecat.com/v2";

/** How long one call may take before it counts as failed (and is tried again later). */
const REQUEST_TIMEOUT_MS = 10_000;

type Fetch = (input: string, init: RequestInit) => Promise<Response>;

export interface RevenueCatApiConfig {
  /** A v2 secret key (`sk_...`) whose only permission is reading and writing customers. */
  secretKey: string;
  projectId: string;
}

/** A RevenueCat call that did not work: the HTTP status only, never the body, the id or the key. */
export class RevenueCatApiError extends Error {
  override readonly name = "RevenueCatApiError";

  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

/**
 * - `requested`: RevenueCat took the request. It deletes later, so this is not yet proof.
 * - `gone`: RevenueCat has no such customer.
 */
export type RevenueCatDeletion = "requested" | "gone";

export interface RevenueCatClient {
  deleteCustomer(appUserId: string): Promise<RevenueCatDeletion>;
}

/** The API settings, or null unless both variables are set (not blank). */
export function revenueCatApiConfig(
  env: Record<string, string | undefined>,
): RevenueCatApiConfig | null {
  const secretKey = env.REVENUECAT_SECRET_KEY?.trim() ?? "";
  const projectId = env.REVENUECAT_PROJECT_ID?.trim() ?? "";
  return secretKey && projectId ? { secretKey, projectId } : null;
}

/** RevenueCat over plain fetch (no server SDK: Flump makes one kind of call). */
export class RevenueCatApiClient implements RevenueCatClient {
  private readonly customersUrl: string;
  /** Set once RevenueCat has answered for this project, so a 404 can be believed. */
  private projectConfirmed = false;

  constructor(
    private readonly config: RevenueCatApiConfig,
    private readonly fetchFn: Fetch = (input, init) => fetch(input, init),
  ) {
    this.customersUrl = `${REVENUECAT_API_URL}/projects/${encodeURIComponent(config.projectId)}/customers`;
  }

  /**
   * Asks RevenueCat to delete the customer and everything it holds about them. A mistyped project
   * id could answer 404 too, which would read as "already gone" for everyone, so the first 404 is
   * believed only once the same project's customer list answers.
   */
  async deleteCustomer(appUserId: string): Promise<RevenueCatDeletion> {
    const status = await this.call("DELETE", `/${encodeURIComponent(appUserId)}`);
    if (status === 404) {
      await this.confirmProject();
      return "gone";
    }
    if (status !== 200) {
      throw new RevenueCatApiError("customer deletion refused", status);
    }
    this.projectConfirmed = true;
    return "requested";
  }

  private async confirmProject(): Promise<void> {
    if (this.projectConfirmed) {
      return;
    }
    const status = await this.call("GET", "?limit=1");
    if (status !== 200) {
      throw new RevenueCatApiError("project not readable, check REVENUECAT_PROJECT_ID", status);
    }
    this.projectConfirmed = true;
  }

  /** The status only: a body can hold a customer's details, so it is dropped unread. */
  private async call(method: "DELETE" | "GET", path: string): Promise<number> {
    let res: Response;
    try {
      res = await this.fetchFn(`${this.customersUrl}${path}`, {
        method,
        headers: { Authorization: `Bearer ${this.config.secretKey}` },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new RevenueCatApiError("RevenueCat could not be reached");
    }
    await res.body?.cancel().catch(() => undefined);
    return res.status;
  }
}
