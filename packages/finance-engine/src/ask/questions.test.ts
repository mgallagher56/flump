import { describe, expect, it } from "vite-plus/test";
import { ASK_QUESTIONS, askQuestionsForPage, isAskQuestionId } from "./questions.js";

describe("ask questions", () => {
  it("knows its own ids and nothing else", () => {
    expect(isAskQuestionId("budget-look-over")).toBe(true);
    expect(isAskQuestionId("free-chat")).toBe(false);
    expect(isAskQuestionId(1)).toBe(false);
  });

  it("lists a page's questions and none from other pages", () => {
    expect(askQuestionsForPage("budget").map((q) => q.id)).toEqual(["budget-look-over"]);
    expect(askQuestionsForPage("mortgage").map((q) => q.id)).toEqual(["mortgage-fix-end"]);
  });

  it.each([
    [
      "budget-look-over",
      ["You could cut it.", "Try trimming it.", "Trim it.", "Spend less there.", "Stop paying it."],
    ],
    [
      "tax-estimate",
      [
        "You could claim more.",
        "This would reduce your tax.",
        "A way to save tax.",
        "A way to save on tax.",
        "It is tax-efficient.",
        "Salary sacrifice works.",
      ],
    ],
    [
      "mortgage-fix-end",
      [
        "Many remortgage then.",
        "Some are switching.",
        "Some switch.",
        "Fix for longer.",
        "Overpaying helps.",
        "Overpay.",
        "Lenders like these.",
        "A lender such as that.",
        "A product transfer.",
      ],
    ],
    ["home-month-change", ["You are on track.", "Well done.", "A great month."]],
    ["pay-explained", ["Pay more in.", "Salary sacrifice works.", "You could opt out."]],
  ] as const)("refuses %s answers that choose for the person", (id, phrases) => {
    const forbidden = ASK_QUESTIONS[id].forbidden;
    for (const phrase of phrases) {
      expect(
        forbidden.some((p) => p.test(phrase)),
        phrase,
      ).toBe(true);
    }
  });

  it("puts each question on its page and area", () => {
    expect(Object.values(ASK_QUESTIONS).map((q) => [q.id, q.page, q.area, q.label])).toEqual([
      ["budget-look-over", "budget", "budget", "Look over my budget"],
      ["tax-estimate", "tax", "selfAssessment", "How was my estimate worked out?"],
      ["mortgage-fix-end", "mortgage", "mortgage", "What affects my rate when my fix ends?"],
      ["home-month-change", "home", "netWorthHistory", "What changed since my last check-in?"],
      ["pay-explained", "pay", "pay", "Explain my take-home pay"],
    ]);
  });

  it("keys each question by its own id", () => {
    for (const [id, q] of Object.entries(ASK_QUESTIONS)) {
      expect(q.id).toBe(id);
    }
  });
});
