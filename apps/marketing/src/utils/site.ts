import { BUSINESS_DETAILS } from "@flump/business-details";
import { getAppUrl } from "./url";

/**
 * Site-wide contact and sign-up settings (E24-T2, E24-T3). Every marketing surface reads the
 * support mailbox, the sign-up call to action and the sign-in address from here, so every page
 * sends people to the same place. Business details come from `@flump/business-details`.
 */
export const SUPPORT_EMAIL = BUSINESS_DETAILS.supportEmail.value;

/** `mailto:` link with an encoded subject. Never put financial data in the subject. */
export function mailto(address: string, subject?: string): string {
  return subject ? `mailto:${address}?subject=${encodeURIComponent(subject)}` : `mailto:${address}`;
}

/** The web app's sign-in, where the header's "Sign in" goes. */
export function signInHref(appUrl: string = getAppUrl()): string {
  return `${appUrl}/login`;
}

/** Where every "Get started" goes: the web app's sign-up. */
export function signUpHref(appUrl: string = getAppUrl()): string {
  return `${appUrl}/signup`;
}

/** Where "Get Flump Plus" goes: sign-up, which then opens the web app's order form (owner, 25 Dec 2026). */
export function plusSignUpHref(appUrl: string = getAppUrl()): string {
  return `${signUpHref(appUrl)}?plan=plus`;
}

/** Where somebody picks an example to look around the web app with, before making an account. */
export function exampleHref(appUrl: string = getAppUrl()): string {
  return `${appUrl}/example`;
}

/**
 * The web app's "Split a bill" calculator, open to signed-out visitors. Straight to the app's own
 * address, as the money guides' links are, so nobody goes through a redirect.
 */
export function splitBillHref(appUrl: string = getAppUrl()): string {
  return `${appUrl}/tools/split-a-bill-calculator`;
}

/** The words of every sign-up button (owner, 23 Dec 2026: it replaced "Join the waitlist"). */
export const SIGN_UP_LABEL = "Get started";

/** The line under a close's question, beside "Get started". */
export const SIGN_UP_LINE = "Create an account and add your own figures.";
