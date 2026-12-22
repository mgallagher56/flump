import type { NewsContact, ResendContacts } from "../modules/news-emails/resend-contacts";

/** Resend's contact list in memory, one contact per address whatever its case. */
export class FakeResendContacts implements ResendContacts {
  readonly held = new Map<string, NewsContact>();
  /** Set to make every call fail (a Resend outage). */
  down = false;
  /** Set to lose the answer to the next join, after Resend has acted on it. */
  loseNextAnswer = false;
  /** Set to run while the next join is on its way back from Resend. */
  duringNextJoin: (() => Promise<void>) | undefined;
  private made = 0;

  /** The addresses emails can go to. */
  reachable(): Array<string> {
    return [...this.held.values()].flatMap((c) => (c.unsubscribed ? [] : [c.email]));
  }

  byEmail(email: string): NewsContact | undefined {
    return [...this.held.values()].find((c) => c.email.toLowerCase() === email.toLowerCase());
  }

  async find(idOrEmail: string): Promise<NewsContact | null> {
    this.answer();
    return this.held.get(idOrEmail) ?? this.byEmail(idOrEmail) ?? null;
  }

  async subscribe(email: string): Promise<string> {
    this.answer();
    const contact = this.byEmail(email) ?? { id: `contact-${++this.made}`, email };
    this.held.set(contact.id, { ...contact, unsubscribed: false });
    const during = this.duringNextJoin;
    this.duringNextJoin = undefined;
    await during?.();
    if (this.loseNextAnswer) {
      this.loseNextAnswer = false;
      throw new Error("Resend timed out");
    }
    return contact.id;
  }

  async unsubscribe(contactId: string): Promise<boolean> {
    this.answer();
    const contact = this.held.get(contactId);
    if (contact) {
      this.held.set(contactId, { ...contact, unsubscribed: true });
    }
    return contact !== undefined;
  }

  async remove(contactId: string): Promise<void> {
    this.answer();
    this.held.delete(contactId);
  }

  async list(): Promise<Array<NewsContact>> {
    this.answer();
    return [...this.held.values()];
  }

  private answer(): void {
    if (this.down) {
      throw new Error("Resend is down");
    }
  }
}
