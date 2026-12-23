/**
 * Signing in with an emailed code on Flump's own screen. Every call goes to Flump's server, which
 * holds the WorkOS secret and every limit; this app has neither. In the data door because only
 * `src/data` may reach the network.
 */
import { BackendError, callBackend } from "@flump/api-client";
import type { ContractSchema } from "@flump/api-client";
import {
  CheckSignInCodeResponse,
  SendSignInCodeRequest,
  SendSignInCodeResponse,
  SIGN_IN_REFUSALS,
  SignInModeResponse,
} from "@flump/api-contract";
import type { SignInProblem } from "@flump/copy/signIn";
import type { SignInDevicePass } from "../device/signInDevicePass";
import type { TokenResult } from "./workos";

type SignedIn = Extract<TokenResult, { ok: true }>;

export interface OwnSignInMode {
  /** The page with the human check. */
  checkUrl: string;
  /** Anyone may join, so a code also makes an account. */
  isOpen: boolean;
}

export interface SignInCodes {
  /**
   * How the server signs people in itself. Null when it does not or cannot be asked, and the browser
   * is then the way in, as it always was.
   */
  mode(): Promise<OwnSignInMode | null>;
  /** The ticket stays in memory: the code works only with it, so only on this phone. */
  sendCode(input: {
    email: string;
    humanCheck: string;
  }): Promise<{ ticket: string } | { problem: SignInProblem }>;
  checkCode(input: {
    ticket: string;
    code: string;
  }): Promise<SignedIn | { problem: SignInProblem }>;
}

/** Someone waits on the first question, and the browser is there if it is not answered. */
const MODE_TIMEOUT_MS = 4000;
const TIMEOUT_MS = 15_000;

function problemFrom(error: unknown): SignInProblem {
  const code = error instanceof BackendError ? error.code : undefined;
  return SIGN_IN_REFUSALS.find((refusal) => refusal === code) ?? "unavailable";
}

export function createSignInCodes(
  apiBaseUrl: string,
  pass: SignInDevicePass,
  fetchImpl?: typeof fetch,
): SignInCodes {
  async function ask<T>(
    path: string,
    schema: ContractSchema<T>,
    body?: object,
    timeoutMs = TIMEOUT_MS,
  ): Promise<T> {
    const { data } = await callBackend(
      { baseUrl: apiBaseUrl, fetch: fetchImpl },
      path,
      body
        ? { method: "POST", body, schema, timeoutMs, idempotencyKey: false }
        : { schema, timeoutMs },
    );
    return data;
  }
  return {
    async mode() {
      try {
        const { on, checkUrl, isOpen } = await ask(
          "/sign-in",
          SignInModeResponse,
          undefined,
          MODE_TIMEOUT_MS,
        );
        return on && checkUrl ? { checkUrl, isOpen } : null;
      } catch {
        return null;
      }
    },
    async sendCode({ email, humanCheck }) {
      const address = SendSignInCodeRequest.shape.email.safeParse(email.trim());
      if (!address.success) {
        return { problem: "email" };
      }
      const device = pass.read();
      try {
        return await ask("/sign-in/code", SendSignInCodeResponse, {
          email: address.data,
          humanCheck,
          device: device ?? undefined,
        });
      } catch (error) {
        return { problem: problemFrom(error) };
      }
    },
    async checkCode({ ticket, code }) {
      const digits = code.replaceAll(/\s/g, "");
      if (!/^\d{6}$/.test(digits)) {
        return { problem: "code_refused" };
      }
      try {
        const signedIn = await ask("/sign-in/session", CheckSignInCodeResponse, {
          ticket,
          code: digits,
        });
        await pass.save(signedIn.device);
        const { accessToken, refreshToken } = signedIn;
        return { ok: true, tokens: { accessToken, refreshToken } };
      } catch (error) {
        return { problem: problemFrom(error) };
      }
    },
  };
}
