import { PRODUCT } from "@flump/product";
type Env = Record<string, string | undefined>;

export interface MailConfig {
  apiKey: string;
  /** The From header: `Name <address>` or a bare address. */
  from: string;
}

/** `Flump <hello@flump.io>` or `hello@flump.io`: one address, no line breaks. */
const FROM_PATTERN =
  /^(?:[^<>\r\n@]+ <[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+>|[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+)$/;

/**
 * Flump's own mail (Resend): on only when RESEND_API_KEY and MAIL_FROM are both set and MAIL_FROM is
 * one sender. Otherwise null, and the mailer is off: boot never fails over mail, and the send
 * routes say mail is not set up. `problem` names the variable at fault, never its value.
 */
export interface MailConfigResult {
  config: MailConfig | null;
  problem: string | null;
}

export function resolveMailConfig(env: Env): MailConfigResult {
  const apiKey = env.RESEND_API_KEY?.trim() ?? "";
  const from = env.MAIL_FROM?.trim() ?? "";
  if (!apiKey && !from) {
    return { config: null, problem: null };
  }
  if (!apiKey) {
    return { config: null, problem: "RESEND_API_KEY is unset while MAIL_FROM is set" };
  }
  if (!from) {
    return { config: null, problem: "MAIL_FROM is unset while RESEND_API_KEY is set" };
  }
  if (!FROM_PATTERN.test(from)) {
    return {
      config: null,
      problem: `MAIL_FROM is not one sender like ${PRODUCT.name} <${PRODUCT.senderExample}>`,
    };
  }
  return { config: { apiKey, from }, problem: null };
}
