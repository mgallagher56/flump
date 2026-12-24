import { describe, expect, it } from "vite-plus/test";
import { AI_APP_FORM, AI_APP_SETUP, aiAppGuides } from "./aiAppSetup.js";

const ADDRESS = "https://api.example.test/mcp";
const guide = (id: string) => aiAppGuides(ADDRESS).find((g) => g.id === id);

describe("the steps for each AI app", () => {
  it("offers Claude first and another app last, each once", () => {
    expect(aiAppGuides(ADDRESS).map((g) => g.id)).toEqual([
      "claude",
      "claudeCode",
      "chatgpt",
      "codex",
      "gemini",
      "antigravity",
      "cursor",
      "other",
    ]);
  });

  it("puts Flump's address in what is copied", () => {
    const copies = aiAppGuides(ADDRESS).flatMap((g) => g.steps.flatMap((s) => s.copy ?? []));
    expect(copies).toEqual([
      "claude mcp add --scope user --transport http flump https://api.example.test/mcp",
      "codex mcp add flump --url https://api.example.test/mcp\ncodex mcp login flump",
      '{\n  "mcpServers": {\n    "flump": {\n      "url": "https://api.example.test/mcp"\n    }\n  }\n}',
    ]);
  });

  it("says plainly where an app cannot be used", () => {
    expect(guide("gemini")?.availability).toContain("Not available in the UK yet.");
    expect(guide("chatgpt")?.availability).toContain("Business, Enterprise and Edu plans only");
  });

  it("points to the form only from apps that have one", () => {
    for (const g of aiAppGuides(ADDRESS)) {
      expect([g.id, g.steps.some((s) => s.text.includes("as below"))]).toEqual([g.id, g.form]);
    }
  });

  it("asks nobody for a token, and never suggests reading messages", () => {
    const words = JSON.stringify([aiAppGuides(ADDRESS), AI_APP_FORM, AI_APP_SETUP]);
    expect(words).not.toMatch(/token|e-?mails?|slack|\u2014/i);
  });

  it("gives the day the steps were checked", () => {
    expect(AI_APP_SETUP.checked).toContain("Steps last checked on 24 Dec 2026.");
    expect(AI_APP_SETUP.stepLabel(2)).toBe("Step 2");
  });
});
