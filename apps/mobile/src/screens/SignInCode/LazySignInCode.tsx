import type { SignInCodeProps } from "./SignInCode";

/**
 * `SignInCode`, loaded only when shown: its web view throws in a build that does not carry one. A
 * plain require, not import(), for the reason `authDeps.ts` gives (Metro would bundle expo twice).
 */
export function LazySignInCode(props: SignInCodeProps) {
  const screen: unknown = require("./SignInCode");
  return isSignInCodeModule(screen) ? <screen.SignInCode {...props} /> : null;
}

function isSignInCodeModule(value: unknown): value is typeof import("./SignInCode") {
  return typeof value === "object" && value !== null && "SignInCode" in value;
}
