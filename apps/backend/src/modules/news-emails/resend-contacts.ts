import { z } from "zod";

export const RESEND_CONTACTS = Symbol("RESEND_CONTACTS");

const RESEND_API_URL = "https://api.resend.com";
const REQUEST_TIMEOUT_MS = 10_000;
const PAGE_SIZE = 100;

type Fetch = (input: string, init: RequestInit) => Promise<Response>;

/** One person on the list, as Resend holds them. The address is personal data: never logged. */
export interface NewsContact {
  id: string;
  email: string;
  unsubscribed: boolean;
}

/** A Resend call that did not work: the HTTP status only, never the body, the address or the key. */
export class ResendContactsError extends Error {
  override readonly name = "ResendContactsError";

  constructor(
    readonly step: "read" | "add" | "stop" | "delete" | "list",
    readonly status?: number,
  ) {
    super(`Resend contacts: ${step} failed${status === undefined ? "" : ` (${status})`}`);
  }
}

export interface ResendContacts {
  /** The contact with this id or address, or null when Resend has none. */
  find(idOrEmail: string): Promise<NewsContact | null>;
  /** Puts the address on the list and lets emails go to it. Safe to repeat. Answers its id. */
  subscribe(email: string): Promise<string>;
  /** Stops every news email to the contact. False when Resend has no such contact. */
  unsubscribe(contactId: string): Promise<boolean>;
  /** Resolves once Resend has no such contact. */
  remove(contactId: string): Promise<void>;
  /** Everyone on the list, stopped or not. */
  list(): Promise<Array<NewsContact>>;
}

export interface ResendContactsConfig {
  apiKey: string;
  /** The Resend segment that is the mailing list. */
  segmentId: string;
}

const ContactId = z.object({ id: z.string().min(1).max(64) });
const Contact = ContactId.extend({ email: z.string(), unsubscribed: z.boolean() });
const ContactPage = z.object({ data: z.array(Contact), has_more: z.boolean() });

/** Resend's contacts over plain fetch (https://resend.com/docs/api-reference/contacts). */
export class ResendContactsClient implements ResendContacts {
  /** Set once this key has read the list, so that "no such contact" can be believed. */
  private listConfirmed = false;

  constructor(
    private readonly config: ResendContactsConfig,
    private readonly fetchFn: Fetch = (input, init) => fetch(input, init),
  ) {}

  async find(idOrEmail: string): Promise<NewsContact | null> {
    const res = await this.call("read", "GET", `/contacts/${encodeURIComponent(idOrEmail)}`);
    if (res.status === 404) {
      await this.confirmList();
      return null;
    }
    return this.body("read", res, Contact);
  }

  async subscribe(email: string): Promise<string> {
    const path = `/contacts/${encodeURIComponent(email)}`;
    // Resend does not say what a create does for an address it has, so an update is tried first.
    const updated = await this.call("add", "PATCH", path, { unsubscribed: false });
    if (updated.status !== 404) {
      const { id } = await this.body("add", updated, ContactId);
      const segment = `/contacts/${encodeURIComponent(id)}/segments/${this.config.segmentId}`;
      const joined = await this.call("add", "POST", segment);
      await joined.body?.cancel().catch(() => undefined);
      if (!joined.ok) {
        throw new ResendContactsError("add", joined.status);
      }
      return id;
    }
    const created = await this.call("add", "POST", "/contacts", {
      email,
      unsubscribed: false,
      segments: [{ id: this.config.segmentId }],
    });
    return (await this.body("add", created, ContactId)).id;
  }

  async unsubscribe(contactId: string): Promise<boolean> {
    const path = `/contacts/${encodeURIComponent(contactId)}`;
    const res = await this.call("stop", "PATCH", path, { unsubscribed: true });
    if (res.status === 404) {
      await this.confirmList();
      return false;
    }
    await this.body("stop", res, ContactId);
    return true;
  }

  async remove(contactId: string): Promise<void> {
    const res = await this.call("delete", "DELETE", `/contacts/${encodeURIComponent(contactId)}`);
    await res.body?.cancel().catch(() => undefined);
    if (res.status === 404) {
      await this.confirmList();
      return;
    }
    if (!res.ok) {
      throw new ResendContactsError("delete", res.status);
    }
  }

  async list(): Promise<Array<NewsContact>> {
    const contacts: Array<NewsContact> = [];
    let after: string | undefined;
    for (;;) {
      const page = await this.page(PAGE_SIZE, after);
      contacts.push(...page.data);
      after = page.data.at(-1)?.id;
      if (!page.has_more || after === undefined) {
        return contacts;
      }
    }
  }

  private async page(limit: number, after?: string): Promise<z.output<typeof ContactPage>> {
    const query = new URLSearchParams({ limit: String(limit) });
    if (after) {
      query.set("after", after);
    }
    const path = `/segments/${this.config.segmentId}/contacts?${query}`;
    const page = await this.body("list", await this.call("list", "GET", path), ContactPage);
    this.listConfirmed = true;
    return page;
  }

  /**
   * A key for another Resend account answers 404 for every contact, which would read as "already
   * gone" for everyone. So a 404 counts only once this key has read our list.
   */
  private async confirmList(): Promise<void> {
    if (!this.listConfirmed) {
      await this.page(1);
    }
  }

  private async call(
    step: ResendContactsError["step"],
    method: string,
    path: string,
    body?: object,
  ): Promise<Response> {
    const headers = new Headers({ Authorization: `Bearer ${this.config.apiKey}` });
    if (body) {
      headers.set("Content-Type", "application/json");
    }
    try {
      return await this.fetchFn(`${RESEND_API_URL}${path}`, {
        method,
        headers,
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new ResendContactsError(step);
    }
  }

  private async body<S extends z.ZodType>(
    step: ResendContactsError["step"],
    res: Response,
    schema: S,
  ): Promise<z.output<S>> {
    const parsed = res.ok ? schema.safeParse(await res.json().catch(() => null)) : null;
    if (!parsed?.success) {
      await res.body?.cancel().catch(() => undefined);
      throw new ResendContactsError(step, res.status);
    }
    return parsed.data;
  }
}
