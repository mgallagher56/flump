import { ADVICE_PATTERNS } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import { HELP_TOPICS, helpTextParts, plainHelpText } from "./article.js";
import type { HelpArticle } from "./article.js";
import { HELP_ARTICLES, openHelpArticles } from "./articles.js";

const linesOf = (article: HelpArticle): Array<string> => [
  article.title,
  article.answer,
  ...[article.phone, article.web].flatMap((way) =>
    way ? [way.open.label, ...way.steps, ...Object.values(way.pictures ?? {})] : [],
  ),
  ...(article.questions ?? []).flatMap((q) => [q.question, q.answer]),
];

const everyLine = HELP_ARTICLES.flatMap((article) =>
  linesOf(article).map((line) => ({ id: article.id, line })),
);

const DIRECTIVE_OR_JUDGING =
  /\b(?:should|best|worst|smart|wise|mistakes?|avoid|recommend\w*|healthy|simply|just|easy|easily|rough)\b/i;

describe("help articles", () => {
  it("gives each article an address of plain words and a topic", () => {
    const topics = new Set(HELP_TOPICS.map((topic) => topic.key));
    for (const article of HELP_ARTICLES) {
      expect(article.id).toMatch(/^[a-z]+(?:-[a-z]+)*$/);
      expect(topics.has(article.topic)).toBe(true);
    }
  });

  it("puts at least one article under every topic", () => {
    const used = new Set(HELP_ARTICLES.map((article) => article.topic));
    expect(HELP_TOPICS.filter((topic) => !used.has(topic.key))).toEqual([]);
  });

  it("closes every bold mark", () => {
    expect(everyLine.filter(({ line }) => line.split("**").length % 2 === 0)).toEqual([]);
  });

  it("keeps every sentence to 25 words at most (COPY-GUIDE 3.1)", () => {
    const long = everyLine.filter(({ line }) =>
      plainHelpText(line)
        .split(/(?<=[.?:])\s+/)
        .some((sentence) => sentence.split(/\s+/).length > 25),
    );
    expect(long).toEqual([]);
  });

  it("explains and never advises or judges", () => {
    const wrong = everyLine.filter(
      ({ line }) =>
        DIRECTIVE_OR_JUDGING.test(line) ||
        ADVICE_PATTERNS.some(({ pattern }) => pattern.test(line)),
    );
    expect(wrong).toEqual([]);
  });

  it("says select or choose, for a finger, a mouse or a keyboard", () => {
    expect(everyLine.filter(({ line }) => /\b(?:click|tap|press)\b/i.test(line))).toEqual([]);
  });
});

const ids = (open: ReadonlyArray<HelpArticle>) => open.map((article) => article.id);

const deletingQuestions = (isOpen: boolean) =>
  openHelpArticles(() => isOpen)
    .find((article) => article.id === "delete-your-account")
    ?.questions?.map((one) => one.question);

const openWith = (...on: ReadonlyArray<string>) =>
  ids(openHelpArticles((feature) => on.includes(feature)));

describe("openHelpArticles", () => {
  it("leaves out the articles of an area that is off", () => {
    const open = ids(openHelpArticles((feature) => feature !== "selfAssessment"));
    expect(open).not.toContain("add-self-assessment-records");
    expect(open).toContain("add-a-bill");
  });

  it("leaves out what only Flump Plus has until both are on", () => {
    expect(openWith("appColours")).not.toContain("change-the-colour");
    expect(openWith("plus")).not.toContain("change-the-colour");
    expect(openWith("appColours", "plus")).toContain("change-the-colour");
  });

  it("keeps the articles that belong to no area", () => {
    const open = ids(openHelpArticles(() => false));
    expect(open).toContain("delete-your-account");
    expect(open).not.toContain("add-a-bill");
  });

  it("leaves out a question about something that is off", () => {
    expect(deletingQuestions(false)).not.toContain("Does this cancel Flump Plus?");
    expect(deletingQuestions(true)).toContain("Does this cancel Flump Plus?");
  });
});

describe("helpTextParts", () => {
  it("splits a step into plain and bold parts", () => {
    expect(helpTextParts("Select **Save**, then **Done**.")).toEqual([
      { text: "Select ", strong: false },
      { text: "Save", strong: true },
      { text: ", then ", strong: false },
      { text: "Done", strong: true },
      { text: ".", strong: false },
    ]);
  });

  it("keeps a step that opens in bold, and one with none", () => {
    expect(helpTextParts("**Save** it")).toEqual([
      { text: "Save", strong: true },
      { text: " it", strong: false },
    ]);
    expect(helpTextParts("Read it")).toEqual([{ text: "Read it", strong: false }]);
  });
});
