import { describe, expect, it } from "vite-plus/test";
import {
  AI_SET_UP,
  AI_SET_UP_APPS,
  AI_SET_UP_MESSAGE,
  AI_SET_UP_OFFER,
  aiSetUpApp,
  aiSetUpMessage,
  aiSetUpSteps,
  savedFiguresLine,
  SET_UP_START,
} from "./aiSetUp.js";

const ADDRESS = "https://api.example.test/mcp";

type Template = (name: string, count: number) => object | string;

const isTemplate = (value: unknown): value is Template => typeof value === "function";

const wordsOf = (value: unknown): Array<string> => {
  if (typeof value === "string") {
    return [value];
  }
  if (isTemplate(value)) {
    return wordsOf(value("your AI app", 4));
  }
  return typeof value === "object" && value !== null ? Object.values(value).flatMap(wordsOf) : [];
};

describe("the AI apps set-up offers", () => {
  it("offers Claude first, and does not let Gemini be picked", () => {
    expect(AI_SET_UP_APPS.map((app) => app.id)).toEqual([
      "claude",
      "codex",
      "chatgpt",
      "gemini",
      "other",
    ]);
    expect(aiSetUpApp("claude")?.name).toBe("Claude");
    expect(aiSetUpApp("gemini")).toBeNull();
    expect(aiSetUpApp("nonsense")).toBeNull();
    expect(aiSetUpApp(null)).toBeNull();
  });

  it("names who gets the file for every app", () => {
    expect(aiSetUpApp("claude")?.maker.lead).toContain("Anthropic, who make Claude");
    expect(aiSetUpApp("codex")?.maker.lead).toContain("OpenAI, who make ChatGPT");
    expect(AI_SET_UP_APPS.every((app) => app.maker.rest.includes("privacy policy"))).toBe(true);
  });
});

describe("the steps for adding Flump", () => {
  it("cuts Claude's to four, with the address to copy in the third", () => {
    const steps = aiSetUpSteps("claude", ADDRESS, true);
    expect(steps).toHaveLength(4);
    expect(steps[0]?.title).toBe("Open claude.ai in your browser");
    expect(steps[2]?.copy).toBe(ADDRESS);
    expect(steps[3]?.hint).toBe(
      "Then come back here. Flump asks you to approve it if you have not yet.",
    );
    expect(aiSetUpSteps("claude", ADDRESS, false)[0]?.title).toBe("Open claude.ai in another tab");
  });

  it("gives the address and what goes in each box for every other app", () => {
    for (const id of ["codex", "chatgpt", "other"] as const) {
      const steps = aiSetUpSteps(id, ADDRESS, false);
      const form = steps.find((step) => step.copy === ADDRESS);
      expect([id, form?.hint?.split("\n")[0]]).toEqual([id, "Name: Flump"]);
      expect(steps.at(-1)?.title).toBe("Come back here and approve it if Flump asks");
    }
  });
});

describe("the message to paste", () => {
  it("starts with what shows on the screen, and asks before anything is sent", () => {
    expect(aiSetUpMessage().startsWith(AI_SET_UP_MESSAGE.start)).toBe(true);
    expect(aiSetUpMessage()).toContain("wait for me to agree before you send anything");
    expect(aiSetUpMessage()).toContain("using the same batchId");
    expect(aiSetUpMessage()).toContain("Do not say anything is saved.");
  });

  it("never suggests reading emails or other messages", () => {
    expect(aiSetUpMessage()).not.toMatch(/e-?mail|slack|inbox|whatsapp/i);
  });
});

describe("what was saved", () => {
  it("lists only what there is", () => {
    expect(savedFiguresLine({ accounts: 5, balances: 120, other: 14 })).toBe(
      "5 accounts, 120 monthly balances and 14 other records",
    );
    expect(savedFiguresLine({ accounts: 1, balances: 1, other: 0 })).toBe(
      "1 account and 1 monthly balance",
    );
    expect(savedFiguresLine({ accounts: 0, balances: 1200, other: 0 })).toBe(
      "1,200 monthly balances",
    );
    expect(savedFiguresLine({ accounts: 0, balances: 0, other: 1 })).toBe("1 other record");
    expect(savedFiguresLine({ accounts: 0, balances: 0, other: 0 })).toBe("");
  });
});

describe("the words", () => {
  const all = [AI_SET_UP, SET_UP_START, AI_SET_UP_OFFER, AI_SET_UP_APPS].flatMap(wordsOf);

  it("gives a name with no capital one at the start of a sentence", () => {
    expect(all.filter((text) => /(^|[.?!] )your AI app/.test(text))).toEqual(["your AI app"]);
    expect(AI_SET_UP.arriving.line("Claude")).toContain("Claude is still sending.");
  });

  it("keeps every sentence to 25 words, with no dash and no ampersand", () => {
    expect(all.length).toBeGreaterThan(80);
    for (const text of all) {
      expect(text).not.toMatch(/[\u2013\u2014&!]/);
      for (const sentence of text.split(/(?<=[.?!])\s/)) {
        expect([sentence, sentence.split(/\s+/).length <= 25]).toEqual([sentence, true]);
      }
    }
  });
});
