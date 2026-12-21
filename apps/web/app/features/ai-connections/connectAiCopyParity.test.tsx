// @vitest-environment node

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vite-plus/test";
import { AI_DATA_ACCESS_COPY } from "./components/AiDataAccessCard/AiDataAccessCard";
import {
  approveTitle,
  CONNECTED_APPS_COPY,
  disconnectTitle,
} from "./components/McpConnectedAppsCard/McpConnectedAppsCard";
import {
  CREATE_FAILED,
  DATA_ACCESS_REQUIRED,
  EXPORT_FAILED,
  EXPORT_NEEDS_DATA,
  GO_TO_DATA_ACCESS,
  HOW_TO_CONNECT_STEPS,
  HOW_TO_CONNECT_TITLE,
  RATE_LIMITED,
  REVOKE_FAILED,
  STAGING_TOGGLE_HINT,
  STAGING_TOGGLE_LABEL,
  TOKENS_UNAVAILABLE,
} from "./components/McpConnectionCard/McpConnectionCard";

/**
 * The mobile Connect AI screen says what web's `McpConnectionCard` and `ConnectAiTab` say (E12 S16,
 * plan 9.10i). Pinned here so a web-only change fails at once.
 */
const MOBILE_COPY = new URL("../../../../mobile/src/copy/connectAi.ts", import.meta.url);

interface MobileConnectAiCopy {
  TOKENS_UNAVAILABLE: string;
  CREATE_FAILED: string;
  REVOKE_FAILED: string;
  RATE_LIMITED: string;
  EXPORT_FAILED: string;
  DATA_ACCESS_REQUIRED: string;
  EXPORT_NEEDS_DATA: string;
  GO_TO_DATA_ACCESS: string;
  AI_DATA_ACCESS: Record<string, string>;
  CONNECTED_APPS: Record<string, string>;
  connectedAppApproveTitle: (name: string) => string;
  connectedAppDisconnectTitle: (name: string) => string;
  TOKEN_EXPIRY_OPTIONS: ReadonlyArray<{ value: string; label: string }>;
  AI_CONNECTIONS: {
    title: string;
    description: string;
    facts: ReadonlyArray<string>;
    createTrigger: string;
    tokenListLabel: string;
  };
  TOKEN_FORM: {
    nameLabel: string;
    defaultName: string;
    expiryLabel: string;
    stagingLabel: string;
    stagingHint: string;
    cancel: string;
    submit: string;
  };
  TOKEN_BANNER: {
    title: string;
    body: string;
    copy: string;
    copied: string;
    copiedToast: string;
  };
  TOKEN_ROW: {
    active: string;
    disconnected: string;
    expired: string;
    canPrepareImports: string;
    notUsedYet: string;
    disconnect: string;
  };
  REVOKE_DIALOG: {
    fallbackTitle: string;
    message: string;
    confirm: string;
    disconnectedToast: string;
  };
  HOW_TO_CONNECT: {
    title: string;
    steps: ReadonlyArray<string>;
    copyAddress: string;
    copyAddressLabel: string;
    addressCopiedToast: string;
    guideLink: string;
  };
  IMPORTS_SECTION: {
    title: string;
    description: string;
    action: string;
  };
  CONTEXT_PACK: {
    title: string;
    description: string;
    anonymizeLabel: string;
    copySummary: string;
    copied: string;
    copiedToast: string;
  };
}

const load = async (): Promise<MobileConnectAiCopy> => {
  const words: MobileConnectAiCopy = await import(/* @vite-ignore */ fileURLToPath(MOBILE_COPY));
  return words;
};

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

/**
 * Web's words that the app has not taken yet: web named the feature "Connect AI" (feature review
 * names, December 2026) and the app follows in its own change. Each entry maps the app's current
 * words to web's; the test below fails once the app catches up, so the entry is then removed.
 */
const APP_CATCHING_UP = {
  "AI connections (preview)": "Connect AI (preview)",
  "AI connections on the Flump website": "Connect AI on the Flump website",
} as const;
const isCatchingUp = (phrase: string): phrase is keyof typeof APP_CATCHING_UP =>
  Object.hasOwn(APP_CATCHING_UP, phrase);
const onWeb = (phrase: string) => (isCatchingUp(phrase) ? APP_CATCHING_UP[phrase] : phrase);

describe("the mobile Connect AI copy matches web's McpConnectionCard and ConnectAiTab", () => {
  it("still has the words web changed ahead of it (remove each entry once the app has them)", async () => {
    const mobile = await load();
    expect([mobile.AI_CONNECTIONS.title, mobile.HOW_TO_CONNECT.guideLink]).toEqual(
      Object.keys(APP_CATCHING_UP),
    );
  });

  it("shares all safe error messages and staging copy", async () => {
    const mobile = await load();
    expect(mobile.TOKENS_UNAVAILABLE).toBe(TOKENS_UNAVAILABLE);
    expect(mobile.CREATE_FAILED).toBe(CREATE_FAILED);
    expect(mobile.REVOKE_FAILED).toBe(REVOKE_FAILED);
    expect(mobile.RATE_LIMITED).toBe(RATE_LIMITED);
    expect(mobile.EXPORT_FAILED).toBe(EXPORT_FAILED);
    expect(mobile.TOKEN_FORM.stagingLabel).toBe(STAGING_TOGGLE_LABEL);
    expect(mobile.TOKEN_FORM.stagingHint).toBe(STAGING_TOGGLE_HINT);
  });

  it("shares What AI can use, word for word, and the lines that point to it", async () => {
    const mobile = await load();
    expect(mobile.AI_DATA_ACCESS).toEqual(AI_DATA_ACCESS_COPY);
    expect(mobile.DATA_ACCESS_REQUIRED).toBe(DATA_ACCESS_REQUIRED);
    expect(mobile.EXPORT_NEEDS_DATA).toBe(EXPORT_NEEDS_DATA);
    expect(mobile.GO_TO_DATA_ACCESS).toBe(GO_TO_DATA_ACCESS);
  });

  it("shares Connected apps, word for word, and its confirm titles", async () => {
    const mobile = await load();
    expect(mobile.CONNECTED_APPS).toEqual(CONNECTED_APPS_COPY);
    expect(mobile.connectedAppApproveTitle("Claude")).toBe(approveTitle("Claude"));
    expect(mobile.connectedAppDisconnectTitle("Claude")).toBe(disconnectTitle("Claude"));
  });

  it("shares the How to connect title, steps and link", async () => {
    const mobile = await load();
    expect(mobile.HOW_TO_CONNECT.title).toBe(HOW_TO_CONNECT_TITLE);
    expect(mobile.HOW_TO_CONNECT.steps).toEqual(HOW_TO_CONNECT_STEPS);
    const card = source("./components/McpConnectionCard/McpConnectionCard.tsx");
    expect(card).toContain(onWeb(mobile.HOW_TO_CONNECT.guideLink));
    expect(card).toContain(mobile.HOW_TO_CONNECT.copyAddressLabel);
    expect(card).toContain(mobile.HOW_TO_CONNECT.addressCopiedToast);
  });

  it("shares the section headers, facts, form labels, badges, dialog and summary export words", async () => {
    const mobile = await load();
    const card = source("./components/McpConnectionCard/McpConnectionCard.tsx");
    const connectAiTab = source("../settings/components/ConnectAiTab/ConnectAiTab.tsx");

    const facts = mobile.AI_CONNECTIONS.facts;
    expect(card).toContain("const REQUESTS_PER_MINUTE = 60;");
    expect(card).toContain(
      "Each connection can make up to {REQUESTS_PER_MINUTE} requests a minute.",
    );
    expect(facts[3]).toBe("Each connection can make up to 60 requests a minute.");

    for (const phrase of [
      mobile.AI_CONNECTIONS.title,
      mobile.AI_CONNECTIONS.description,
      facts[0],
      facts[1],
      facts[2],
      mobile.AI_CONNECTIONS.createTrigger,
      mobile.AI_CONNECTIONS.tokenListLabel,
      mobile.TOKEN_FORM.nameLabel,
      mobile.TOKEN_FORM.defaultName,
      mobile.TOKEN_FORM.expiryLabel,
      mobile.TOKEN_FORM.cancel,
      mobile.TOKEN_FORM.submit,
      ...mobile.TOKEN_EXPIRY_OPTIONS.map((opt) => opt.label),
      mobile.TOKEN_BANNER.title,
      mobile.TOKEN_BANNER.body,
      mobile.TOKEN_BANNER.copy,
      mobile.TOKEN_BANNER.copied,
      mobile.TOKEN_BANNER.copiedToast,
      mobile.TOKEN_ROW.active,
      mobile.TOKEN_ROW.disconnected,
      mobile.TOKEN_ROW.expired,
      mobile.TOKEN_ROW.canPrepareImports,
      mobile.TOKEN_ROW.notUsedYet,
      mobile.TOKEN_ROW.disconnect,
      mobile.REVOKE_DIALOG.fallbackTitle,
      mobile.REVOKE_DIALOG.message,
      mobile.REVOKE_DIALOG.confirm,
      mobile.REVOKE_DIALOG.disconnectedToast,
      mobile.CONTEXT_PACK.title,
      mobile.CONTEXT_PACK.description,
      mobile.CONTEXT_PACK.anonymizeLabel,
      mobile.CONTEXT_PACK.copySummary,
      mobile.CONTEXT_PACK.copiedToast,
    ]) {
      expect(card).toContain(onWeb(phrase));
    }

    for (const phrase of [
      mobile.IMPORTS_SECTION.title,
      mobile.IMPORTS_SECTION.description,
      mobile.IMPORTS_SECTION.action,
    ]) {
      expect(connectAiTab).toContain(phrase);
    }
  });
});
