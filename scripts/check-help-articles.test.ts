import { describe, expect, test } from "bun:test";
import type { HelpArticle } from "../packages/copy/src/help/article";
import type { FmPage } from "./lib/functionality-map";
import {
  checkedArticles,
  helpedParts,
  labelProblems,
  linkProblems,
  mapParts,
  parseLeftOut,
  renderHelpView,
  staleLeftOut,
  staleProblems,
  uncoveredNewParts,
  wordsInSources,
} from "./lib/help-articles";

const page = (over: Partial<FmPage>): FmPage => ({
  id: "accounts",
  app: "web",
  route: "/app/accounts",
  title: "Accounts",
  auth: "required",
  purpose: "See your accounts.",
  route_file: "a.tsx",
  sections: [{ id: "list", component: "list.tsx", facts_read: ["account-balance"] }],
  ...over,
});
const PAGES = [
  page({}),
  page({
    id: "detail",
    app: "mobile",
    route: "/accounts/:id",
    sections: [{ id: "close", component: "c.tsx" }],
  }),
];

const article = (over: Partial<HelpArticle> = {}): HelpArticle => ({
  id: "close-it",
  topic: "accounts",
  title: "Close it",
  answer: "It closes.",
  words: "",
  web: { open: { label: "Open", path: "/app/accounts?tab=a" }, steps: ["Select **Close**."] },
  related: [],
  parts: ["web/accounts.list"],
  ...over,
});
const webSteps = (step: string) => ({
  web: { open: { label: "Open", path: "/app/accounts" }, steps: [step] },
});
const messages = (problems: ReadonlyArray<{ message: string }>) => problems.map((p) => p.message);

describe("linkProblems", () => {
  test("passes an article whose links all exist", () => {
    expect(linkProblems([article()], PAGES)).toEqual([]);
  });

  test("names a part that was renamed or removed", () => {
    const [problem] = messages(linkProblems([article({ parts: ["web/accounts.gone"] })], PAGES));
    expect(problem).toContain("web/accounts.gone is not in");
  });

  test("refuses a missing related article, a repeated id and no parts", () => {
    expect(messages(linkProblems([article({ related: ["nope"] })], PAGES))[0]).toContain('"nope"');
    expect(messages(linkProblems([article(), article()], PAGES))).toEqual([
      "two articles have this id",
    ]);
    expect(messages(linkProblems([article({ parts: [] })], PAGES))[0]).toContain("names no part");
  });

  test("refuses an address no page of that app has", () => {
    const phone = { open: { label: "Open", path: "/accounts/7" }, steps: [] };
    const both = article({ phone, parts: ["web/accounts.list", "mobile/detail.close"] });
    expect(linkProblems([both], PAGES)).toEqual([]);
    const wrong = { ...both, phone: { ...phone, open: { label: "Open", path: "/app/accounts" } } };
    expect(messages(linkProblems([wrong], PAGES))).toEqual([
      "phone: no page has the address /app/accounts",
    ]);
  });

  test("steps for an app need a part of that app", () => {
    const phone = { open: { label: "Open", path: "/accounts/7" }, steps: [] };
    expect(messages(linkProblems([article({ phone })], PAGES))[0]).toContain("no mobile part");
  });
});

describe("labelProblems", () => {
  const none = wordsInSources([]);
  const check = (source: string, over: Partial<HelpArticle> = {}) =>
    messages(labelProblems([article(over)], { phone: none, web: wordsInSources([source]) }));

  test("finds a label in a string, in JSX text and in a template", () => {
    expect(check('export const A = { close: "Close" };')).toEqual([]);
    expect(check("<Button>\n  Close\n</Button>")).toEqual([]);
    const steps = webSteps("Select **Add to bills**.");
    expect(check("const a = `Add to ${category}`;", steps)).toEqual([]);
  });

  test("fails when the label was renamed, though a comment still has the old words", () => {
    const renamed = '/** The "Close" button. */\n// "Close"\nconst A = "Shut";';
    expect(check(renamed)[0]).toContain('"Close" is not on any screen of the website');
  });

  test("a template that is nearly all value matches nothing", () => {
    const steps = webSteps("Select **Add anything**.");
    expect(check("const a = `Add ${name}`;", steps)).toHaveLength(1);
  });

  test("words in the phone's sources do not prove a website step", () => {
    const words = { phone: wordsInSources(['"Close"']), web: none };
    expect(labelProblems([article()], words)).toHaveLength(1);
  });

  test("checks the labels in an answer too", () => {
    const questions = [{ question: "Again?", answer: "Select **Reopen**." }];
    expect(check('"Close"', { questions })[0]).toContain('"Reopen"');
  });
});

const listReading = (facts_read: Array<string>) =>
  mapParts([page({ sections: [{ id: "list", component: "l", facts_read }] })]);

describe("staleProblems", () => {
  const before = mapParts(PAGES);
  const now = mapParts([page({ purpose: "See and close your accounts." })]);
  const run = (over: Partial<Parameters<typeof staleProblems>[0]> = {}) =>
    staleProblems({
      articles: [article()],
      changedArticles: new Set<string>(),
      before,
      now,
      checked: new Set<string>(),
      ...over,
    });

  test("names the article when its part changed and it did not", () => {
    expect(messages(run())[0]).toContain("Help-checked: close-it");
  });

  test("passes once the article changed or a commit says it was checked", () => {
    expect(run({ changedArticles: new Set(["close-it"]) })).toEqual([]);
    expect(run({ checked: checkedArticles("fix: a\n\nHelp-checked: other, close-it\n") })).toEqual(
      [],
    );
  });

  test("passes when nothing changed, and when only the order of the facts did", () => {
    expect(run({ now: before })).toEqual([]);
    expect(run({ before: listReading(["a", "b"]), now: listReading(["b", "a"]) })).toEqual([]);
  });

  test("a part's facts, component and address count as a change", () => {
    const changed = [
      page({ route: "/app/other" }),
      page({ sections: [{ id: "list", component: "other.tsx", facts_read: ["account-balance"] }] }),
      page({ sections: [{ id: "list", component: "list.tsx", facts_read: ["account-name"] }] }),
    ];
    for (const one of changed) {
      expect(run({ now: mapParts([one]) })).toHaveLength(1);
    }
  });
});

describe("checkedArticles", () => {
  test("reads only a line of its own", () => {
    expect([...checkedArticles("say Help-checked: a\nHelp-checked: b\n")]).toEqual(["b"]);
    expect([...checkedArticles("Help-checked:\nfix: b")]).toEqual([]);
  });
});

describe("parts with no article", () => {
  const grown = [
    ...PAGES,
    page({ id: "new", sections: [{ id: "one", component: "o" }] }),
    page({ id: "home", app: "marketing", auth: "public" }),
    page({ id: "rollout", auth: "admin" }),
  ];
  const run = (leftOut = new Map<string, string>(), articles = [article()]) =>
    uncoveredNewParts({ articles, before: mapParts(PAGES), helped: helpedParts(grown), leftOut });

  test("lists a new part, but not the site's or staff pages, nor one main already had", () => {
    expect(run()).toEqual(["web/new.one"]);
  });

  test("an article or a note settles it", () => {
    expect(run(new Map([["web/new.one", "Its title only."]]))).toEqual([]);
    expect(run(undefined, [article({ parts: ["web/new.one"] })])).toEqual([]);
  });

  test("a note needs a reason, and goes once its part has an article or is gone", () => {
    expect(() => parseLeftOut("web/new.one:")).toThrow("has no reason");
    expect(parseLeftOut("# nothing yet\n").size).toBe(0);
    const notes = parseLeftOut("web/accounts.list: a\nweb/gone.x: b\nmobile/detail.close: c\n");
    expect(staleLeftOut(notes, [article()], mapParts(PAGES))).toEqual([
      "web/accounts.list",
      "web/gone.x",
    ]);
  });

  test("the view lists each part under one of its three headings", () => {
    const view = renderHelpView(grown, [article()], new Map([["mobile/detail.close", "Why."]]));
    expect(view).toContain("1 of 3 parts have an article, and 1 have neither");
    expect(view).toContain("| web/accounts.list | close-it |");
    expect(view).toContain("- web/new.one\n");
    expect(view).toContain("- mobile/detail.close: Why.");
  });
});
