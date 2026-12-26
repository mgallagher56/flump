import { describe, expect, it } from "vite-plus/test";
import {
  AI_CONNECTIONS,
  APPROVE_SIGN_IN,
  approveAppMessage,
  CONNECTED_APPS,
  connectedAppApproveTitle,
  connectedAppDisconnectTitle,
  formatConnectedAppTime,
  REVOKE_DIALOG,
  TOKEN_ROW,
  WAITING_APP,
} from "./connectAi.js";

describe("the Connect AI words", () => {
  it("a token row's lines", () => {
    expect(TOKEN_ROW.disconnectLabel("Claude")).toBe("Disconnect Claude");
    expect(TOKEN_ROW.lastUsedOn("21/12/2026")).toBe("Last used 21/12/2026");
    expect(TOKEN_ROW.lastUsed("2026-12-21T12:00:00.000Z")).toBe("Last used 21 Dec 2026");
    expect(TOKEN_ROW.requestCount(0)).toBe("0 requests");
    expect(TOKEN_ROW.requestCount(1)).toBe("1 request");
    expect(TOKEN_ROW.requestCount(1200)).toBe("1,200 requests");
  });

  it("the confirm titles", () => {
    expect(REVOKE_DIALOG.title("Claude")).toBe("Disconnect Claude?");
    expect(connectedAppApproveTitle("Claude")).toBe("Approve Claude?");
    expect(connectedAppDisconnectTitle("Claude")).toBe("Disconnect Claude?");
  });

  it("the approval page names the app, the person and what is shared", () => {
    expect(APPROVE_SIGN_IN.title("claude.ai")).toBe("Connect claude.ai to Flump?");
    expect(APPROVE_SIGN_IN.title(null)).toBe("Connect an AI app to Flump?");
    expect(APPROVE_SIGN_IN.signedInAs("sam@example.com")).toBe(
      "You are signed in as sam@example.com.",
    );
    expect(APPROVE_SIGN_IN.reads(["Budget", "Savings goals"])).toBe(
      "Read what you share with AI: Budget, Savings goals.",
    );
  });

  it("a connected app's day is the London day", () => {
    // 23:30 UTC on 30 June is 00:30 on 1 July in London (BST).
    expect(formatConnectedAppTime("2026-06-30T23:30:00.000Z")).toBe("1 Jul 2026");
  });

  it("says which app waits, or how many", () => {
    expect(WAITING_APP.one("Claude")).toBe(
      "Claude is waiting for your approval. It can read nothing until then.",
    );
    expect(WAITING_APP.many(2)).toBe(
      "2 AI apps are waiting for your approval. They can read nothing until then.",
    );
  });

  it("says in the approve step what is shared, and names and details only while they are", () => {
    expect(approveAppMessage()).toBe(CONNECTED_APPS.approveMessage);
    expect(approveAppMessage(["Budget", "Income"], true)).toBe(
      `${CONNECTED_APPS.approveReads(["Budget", "Income"])} ${CONNECTED_APPS.approveDetails}`,
    );
  });

  it("states the request limit", () => {
    expect(AI_CONNECTIONS.facts).toContain("Each connection can make up to 60 requests a minute.");
  });
});
