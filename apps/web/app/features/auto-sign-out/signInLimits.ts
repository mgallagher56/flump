const MINUTE_MS = 60_000;

export const UNUSED_MS = 15 * MINUTE_MS;
export const LONGEST_MS = 12 * 60 * MINUTE_MS;
export const WARNING_MS = MINUTE_MS;
export const TELL_EVERY_MS = MINUTE_MS;

export const CLOSED_SECONDS = 60;
export const AWAY_SECONDS = UNUSED_MS / 1000;

const SIGN_IN_ENDS = ["unused", "closed", "longest"] as const;
export type SignInEnd = (typeof SIGN_IN_ENDS)[number];

export const signInEndFrom = (value: unknown): SignInEnd | null =>
  SIGN_IN_ENDS.find((end) => end === value) ?? null;

export const WEB_SESSION_PATH = "/web-session";

export interface SignInLeft {
  usedAgoMs: number;
  endsInMs: number;
}

export interface WebSignInState {
  isKept: boolean;
  endsInMs: number;
}
