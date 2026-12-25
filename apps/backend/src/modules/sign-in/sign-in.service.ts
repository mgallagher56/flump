import type {
  CheckSignInCodeResponse,
  SignInModeResponse,
  SignInRefusal,
} from "@flump/api-contract";
import { HttpException, Inject, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { WorkOS } from "@workos-inc/node";
import { z } from "zod";
import { isProductionLike } from "../../auth/mcp-access";
import { safeErrorSummary } from "../../common/log-safe";
import { isTurnstileTestSecret, signInConfig } from "../../config/sign-in.config";
import type { SignInConfig } from "../../config/sign-in.config";
import { reportException } from "../../observability/report";
import { addressLimits } from "../../security/client-key";
import type { RateLimitWindow, SharedRateLimitStore } from "../../security/rate-limit.store";
import { SHARED_RATE_LIMIT_STORE } from "../../security/shared-rate-limit";
import { SignInCodesStore } from "./sign-in-codes.store";
import {
  codeDigest,
  isCodeFor,
  newTicketId,
  openDevice,
  openTicket,
  sealDevice,
  sealTicket,
  TICKET_MS,
} from "./sign-in-seals";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Tries at one emailed code. */
const TRIES: RateLimitWindow = { limit: 5, windowMs: 10 * MINUTE };
/**
 * Wrong codes in a day for one address: over every browser that has not signed in to it before, and
 * over every browser that has. Apart, so a stranger cannot use up the second, and both there, so
 * collecting many passes gains nothing.
 */
const STRANGER_TRIES: RateLimitWindow = { limit: 10, windowMs: DAY };
const KNOWN_TRIES: RateLimitWindow = { limit: 20, windowMs: DAY };
/**
 * A stranger can use up the limits on an address, so a browser that has signed in to it before does
 * not share them: its codes count against itself and its guesses against their ticket. Anyone else
 * has WorkOS's own page to fall back on.
 */
const LIMITS = {
  /** Before the human check, only to spare Cloudflare: many people can share one address. */
  askFromAddress: [{ limit: 60, windowMs: 15 * MINUTE }],
  sendFromAddress: [{ limit: 20, windowMs: 15 * MINUTE }],
  sendToEmail: [
    { limit: 2, windowMs: MINUTE },
    { limit: 6, windowMs: HOUR },
    { limit: 15, windowMs: DAY },
  ],
  /** Over every browser that has signed in to the address before, however many passes there are. */
  sendToKnown: [{ limit: 30, windowMs: DAY }],
  /** Totals over everyone only raise an alert: refusing would let a few people stop them all. */
  sendTotal: [{ limit: 60, windowMs: HOUR }],
  checkFromAddress: [{ limit: 30, windowMs: 15 * MINUTE }],
  checkTotal: [{ limit: 200, windowMs: HOUR }],
} as const satisfies Record<string, ReadonlyArray<RateLimitWindow>>;

/** At most one alert of a kind an hour, however many servers see it. */
const ALERT: RateLimitWindow = { limit: 1, windowMs: HOUR };

/**
 * Every reply to "send me a code" goes out this long after the work starts, done or not. Sending a
 * code takes WorkOS longer than not sending one, so waiting for it would show who has an account.
 * Sending goes on after the reply.
 */
export const REPLY_MS = 1000;

const HUMAN_CHECK_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
/** The widget's `action`, so a check passed for another form cannot be spent here. */
const HUMAN_CHECK_ACTION = "sign-in";
const HumanCheckAnswer = z.object({
  success: z.boolean(),
  action: z.string().optional(),
  hostname: z.string().optional(),
});

/** WorkOS's answers to a right code when this account must sign in some other way. */
const OTHER_PAGE_CODES: ReadonlySet<string> = new Set([
  "email_verification_required",
  "mfa_challenge",
  "mfa_enrollment",
  "organization_authentication_methods_required",
  "organization_selection_required",
  "sso_required",
]);

const REFUSAL_STATUS: Record<SignInRefusal, number> = {
  human_check: 400,
  code_refused: 400,
  blocked: 403,
  other_page: 403,
  too_many: 429,
  unavailable: 503,
};

export const refuse = (code: SignInRefusal): HttpException =>
  new HttpException({ code, message: "We could not sign you in." }, REFUSAL_STATUS[code]);

/** Reported when far more codes than usual are asked for or tried. */
export class SignInAlert extends Error {
  override readonly name = "SignInAlert";
}

/** Who is asking: their own address and browser, never the web server's. */
export interface Caller {
  ip: string;
  userAgent?: string;
}

const text = z.string().optional().catch(undefined);
const WorkosCodes = z.object({ code: text, error: text });
/** WorkOS's failures come in two shapes: the code is on the error, or in the body it carries. */
const WorkosFailure = WorkosCodes.extend({
  status: z.number().catch(0),
  rawData: WorkosCodes.optional().catch(undefined),
});

function workosFailure(error: unknown): { code: string; status: number } {
  const { data } = WorkosFailure.safeParse(error);
  const code = data?.code ?? data?.error ?? data?.rawData?.code ?? data?.rawData?.error ?? "";
  return { code, status: data?.status ?? 0 };
}

/** For the log. Never WorkOS's own words, which could name the address. */
function describeFailure(error: unknown): string {
  const { code, status } = workosFailure(error);
  return `${error instanceof Error ? error.name : "unknown"} ${status} ${code}`.trim();
}

/**
 * WorkOS's own host said outright, because the library reads WORKOS_API_HOSTNAME itself when it is
 * left out and the key must go nowhere else. The tests' stand-in for WorkOS runs on this machine.
 */
function workosClient(config: SignInConfig): WorkOS {
  const { env } = process;
  const isStandIn = env.WORKOS_API_HOSTNAME === "localhost" && !isProductionLike(env);
  return new WorkOS({
    apiKey: config.workosApiKey,
    timeout: 5000,
    // Sent again after a slow answer, one request would email two codes, or spend a right code and
    // then hear that it is wrong.
    maxRetries: 0,
    ...(isStandIn
      ? { apiHostname: "localhost", https: false, port: Number(env.WORKOS_API_PORT) }
      : { apiHostname: "api.workos.com", https: true, port: 443 }),
  });
}

const delay = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

/**
 * One name for every spelling of an inbox, so that they share its limits: me+anything@ is
 * taken for me@ everywhere, and Gmail also ignores dots and answers to googlemail.com. Only ever a counter's
 * name: the code goes to the address as typed.
 */
function inboxOf(email: string): string {
  const at = email.lastIndexOf("@");
  const name = email.slice(0, at).replace(/\+.*$/, "");
  const domain = email.slice(at + 1);
  return domain === "gmail.com" || domain === "googlemail.com"
    ? `${name.replaceAll(".", "")}@gmail.com`
    : `${name}@${domain}`;
}

/**
 * Signing in with an emailed code on Flump's own pages, for web and phone alike. The one place that
 * asks WorkOS to send a code or to check one, so every protection is here and neither client can go
 * round it. Nothing here logs an address, a code, a ticket or a token.
 */
@Injectable()
export class SignInService {
  private readonly logger = new Logger("SignIn");

  constructor(
    @Inject(SHARED_RATE_LIMIT_STORE) private readonly limits: SharedRateLimitStore,
    private readonly codes: SignInCodesStore,
  ) {}

  /** 404 while Flump's own sign-in is off, whatever was sent. */
  requireOn(): void {
    this.config();
  }

  mode(): SignInModeResponse {
    const config = signInConfig(process.env);
    return {
      on: config !== null,
      checkUrl: config && new URL("/sign-in/check", config.webOrigin).toString(),
    };
  }

  /** Always a ticket, whether or not a code was sent: the answer says nothing about the account. */
  async sendCode(input: {
    email: string;
    humanCheck: string;
    device?: string;
    caller: Caller;
  }): Promise<{ ticket: string }> {
    const config = this.config();
    const secret = config.workosApiKey;
    const email = input.email.trim().toLowerCase();
    const mailbox = inboxOf(email);
    await this.countAddress(input.caller.ip, "ask", LIMITS.askFromAddress);
    await this.requireHuman(config, input.humanCheck, input.caller.ip);
    const known = input.device ? openDevice(secret, input.device, email) : null;
    if (known) {
      await this.count(`device:${known}:send`, LIMITS.sendToEmail);
      await this.count(`email:${mailbox}:send-known`, LIMITS.sendToKnown);
    } else {
      await this.countAddress(input.caller.ip, "send", LIMITS.sendFromAddress);
      await this.count(`email:${mailbox}:send`, LIMITS.sendToEmail);
    }
    await this.watch("codes asked for", "all:send", LIMITS.sendTotal);

    const ticketId = newTicketId();
    let failure: unknown = null;
    const due = delay(REPLY_MS);
    // Goes on after the reply when it is slow; the code still works, since it is noted when sent.
    void this.requestCode(config, ticketId, email, input.caller).catch((error: unknown) => {
      this.logger.warn(`code request failed: ${describeFailure(error)}`);
      failure = error;
    });
    await due;
    if (failure) {
      throw refuse("unavailable");
    }
    return { ticket: sealTicket(secret, { id: ticketId, email, known: known !== null }) };
  }

  async checkCode(input: {
    ticket: string;
    code: string;
    caller: Caller;
  }): Promise<CheckSignInCodeResponse> {
    const config = this.config();
    const secret = config.workosApiKey;
    // Opened first: made-up tickets must not use up the allowance of a shared internet address.
    const ticket = openTicket(secret, input.ticket);
    if (!ticket) {
      throw refuse("code_refused");
    }
    await this.countAddress(input.caller.ip, "check", LIMITS.checkFromAddress);
    // Counted before the code is looked at, so tries sent all at once cannot slip past.
    await this.count(`ticket:${ticket.id}`, [TRIES]);
    const [addressKey, addressTries] = ticket.known
      ? ([`email:${ticket.email}:check-known`, KNOWN_TRIES] as const)
      : ([`email:${ticket.email}:check`, STRANGER_TRIES] as const);
    await this.count(addressKey, [addressTries]);
    await this.watch("codes checked", "all:check", LIMITS.checkTotal);
    const sent = await this.guarded(this.codes.find(ticket.id));
    if (!sent || !isCodeFor(secret, ticket.id, input.code, sent.digest)) {
      throw refuse("code_refused");
    }
    // Once only, even for the same right code sent many times at once.
    if (!(await this.guarded(this.codes.use(ticket.id)))) {
      throw refuse("code_refused");
    }
    // The right code is not a wrong try, whatever WorkOS then says.
    await this.giveBack(addressKey, addressTries);
    try {
      const { accessToken, refreshToken, user } = await workosClient(
        config,
      ).userManagement.authenticateWithMagicAuth({
        clientId: config.workosClientId,
        code: input.code,
        email: ticket.email,
        ipAddress: input.caller.ip,
        userAgent: input.caller.userAgent,
        ...(sent.attempt && { radarAuthAttemptId: sent.attempt }),
      });
      return {
        accessToken,
        refreshToken,
        user: {
          object: "user",
          id: user.id,
          email: user.email,
          emailVerified: user.emailVerified,
          profilePictureUrl: user.profilePictureUrl,
          firstName: user.firstName,
          lastName: user.lastName,
          lastSignInAt: user.lastSignInAt?.toISOString() ?? null,
          createdAt: user.createdAt.toISOString(),
          updatedAt: user.updatedAt.toISOString(),
          externalId: user.externalId,
        },
        device: sealDevice(secret, ticket.email),
      };
    } catch (error) {
      const { code, status } = workosFailure(error);
      if (code === "policy_denied") {
        throw refuse("blocked");
      }
      if (OTHER_PAGE_CODES.has(code)) {
        throw refuse("other_page");
      }
      this.logger.warn(`code check failed: ${describeFailure(error)}`);
      if (status === 429) {
        throw refuse("too_many");
      }
      // Too old or already used. Any other answer is a fault of Flump's or WorkOS's, not the code's.
      throw refuse(status === 400 ? "code_refused" : "unavailable");
    }
  }

  /**
   * Asks WorkOS to email a code and notes it under the ticket. An address with no account gets one,
   * unless sign-up is off in WorkOS. Throws only for a fault that is the same for every address: a
   * refusal of this one could tell who has an account, so it is only noted.
   */
  private async requestCode(
    config: SignInConfig,
    ticketId: string,
    email: string,
    caller: Caller,
  ): Promise<void> {
    const { userManagement } = workosClient(config);
    try {
      const made = await userManagement.createMagicAuth({
        email,
        ipAddress: caller.ip,
        userAgent: caller.userAgent,
      });
      await this.codes.save(
        {
          ticketId,
          digest: codeDigest(config.workosApiKey, ticketId, made.code),
          attempt: made.radarAuthAttemptId ?? null,
        },
        new Date(Date.now() + TICKET_MS),
      );
    } catch (error) {
      const { status } = workosFailure(error);
      // No answer, a fault of WorkOS's or a refused key, or a fault of our own store.
      if (status === 0 || status === 401 || status >= 500) {
        throw error;
      }
      this.logger.warn(`code not sent: ${describeFailure(error)}`);
    }
  }

  /** A fault here is only noted: it must not stop someone with the right code. */
  private async giveBack(name: string, window: RateLimitWindow): Promise<void> {
    try {
      await this.limits.refund(this.key(name), window);
    } catch (error) {
      this.logger.warn(`sign-in limit not given back: ${safeErrorSummary(error)}`);
    }
  }

  /** Cloudflare Turnstile. No answer or a bad answer both refuse. */
  private async requireHuman(config: SignInConfig, token: string, ip: string): Promise<void> {
    const secret = config.turnstileSecret;
    const isTestSecret = isTurnstileTestSecret(secret);
    if (isTestSecret && isProductionLike(process.env)) {
      throw refuse("unavailable");
    }
    let answer: z.infer<typeof HumanCheckAnswer>;
    try {
      const response = await fetch(HUMAN_CHECK_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ secret, response: token, remoteip: ip }),
        signal: AbortSignal.timeout(5000),
      });
      answer = HumanCheckAnswer.parse(await response.json());
    } catch (error) {
      this.logger.warn(`human check unavailable: ${safeErrorSummary(error)}`);
      throw refuse("unavailable");
    }
    const isOurs =
      isTestSecret ||
      (answer.action === HUMAN_CHECK_ACTION && answer.hostname === config.webOrigin.hostname);
    if (!answer.success || !isOurs) {
      throw refuse("human_check");
    }
  }

  private key(name: string): string {
    return `sign-in:${name}`;
  }

  /** Counts one, or refuses. */
  private async count(name: string, windows: ReadonlyArray<RateLimitWindow>): Promise<void> {
    const { allowed } = await this.guarded(this.limits.hit(this.key(name), windows));
    if (!allowed) {
      throw refuse("too_many");
    }
  }

  private async countAddress(
    ip: string,
    step: "ask" | "send" | "check",
    limits: ReadonlyArray<RateLimitWindow>,
  ): Promise<void> {
    for (const { address, windows } of addressLimits(ip, limits)) {
      await this.count(`ip:${address}:${step}`, windows);
    }
  }

  /** Counts one over everyone. Past the limit someone should look, but nobody is refused. */
  private async watch(
    what: string,
    name: string,
    windows: ReadonlyArray<RateLimitWindow>,
  ): Promise<void> {
    const { allowed } = await this.guarded(this.limits.hit(this.key(name), windows));
    if (allowed) {
      return;
    }
    const alert = await this.guarded(this.limits.hit(this.key(`alert:${name}`), [ALERT]));
    if (alert.allowed) {
      const message = `Unusually many sign-in ${what} in the last hour`;
      this.logger.error(message);
      reportException(new SignInAlert(message));
    }
  }

  /** The limits are the protection, so when they cannot be read nobody signs in. */
  private async guarded<T>(work: Promise<T>): Promise<T> {
    try {
      return await work;
    } catch (error) {
      this.logger.error(`sign-in limits unavailable: ${safeErrorSummary(error)}`);
      throw refuse("unavailable");
    }
  }

  private config(): SignInConfig {
    const config = signInConfig(process.env);
    if (!config) {
      throw new NotFoundException();
    }
    return config;
  }
}
