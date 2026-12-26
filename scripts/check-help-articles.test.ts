import { afterAll, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { HelpArticle } from "../packages/copy/src/help/article";
import { sharedFilesUsedBy, wordsInFiles } from "./lib/app-words";
import type { FmPage } from "./lib/functionality-map";
import { loadFunctionalityMap } from "./lib/functionality-map-fs";
import {
  checkedArticles,
  helpedParts,
  labelProblems,
  linkProblems,
  mapParts,
  parseLeftOut,
  pictureProblems,
  renderHelpView,
  staleLeftOut,
  staleProblems,
  uncoveredNewParts,
} from "./lib/help-articles";
import { failuresSinceMain, HELP_DIR } from "./lib/help-history";
import { repoRoot } from "./lib/scan";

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

const inApp = (source: string) => wordsInFiles([{ path: "a.tsx", source }]);

describe("labelProblems", () => {
  const none = wordsInFiles([]);
  const check = (source: string, over: Partial<HelpArticle> = {}) =>
    messages(labelProblems([article(over)], { phone: none, web: inApp(source) }));

  test("finds a label in a string and in JSX text", () => {
    expect(check('export const A = { close: "Close" };')).toEqual([]);
    expect(check("const a = <Button>\n  Close\n</Button>;")).toEqual([]);
  });

  test("fails when the label was renamed, though comments still have the old words", () => {
    const renamed = '/** The "Close" button. */\n// "Close"\nconst A = "Shut"; // was "Close"';
    expect(check(renamed)[0]).toContain('"Close" is not on any screen of the website');
  });

  test("a name only a screen reader or a test sees does not count", () => {
    const hidden = '<B aria-label="Close" data-testid="Close" testID="Close" id="Close" />';
    expect(check(`const a = ${hidden};`)).toHaveLength(1);
    expect(check('const a = <B accessibilityLabel="Close" label="Shut" />;')).toHaveLength(1);
  });

  test("a type, a quoted key and a spoken label in an object do not count", () => {
    expect(check('type A = "Close";')).toHaveLength(1);
    expect(check('const a = { "Close": 1 };')).toHaveLength(1);
    expect(check('const a = { accessibilityLabel: "Close" };')).toHaveLength(1);
    expect(check('const a = { name: "Close" } as const satisfies B;')).toEqual([]);
  });

  test("a string that holds a comment mark hides nothing after it", () => {
    expect(check('const a = <B accept="image/*">Close</B>; /* end */')).toEqual([]);
  });

  test("a template counts when its values are words of the app too", () => {
    const template = 'const a = `Add to ${category}`; const b = "bills";';
    expect(check(template, webSteps("Select **Add to bills**."))).toEqual([]);
    expect(check(template, webSteps("Select **Add to bananas**."))).toHaveLength(1);
  });

  test("part of a label is not the label", () => {
    const parts = 'const had = "I had this"; const a = `${had} before ${editing ? "it" : "May"}`;';
    expect(check(parts, webSteps("Leave **I had this before May** on."))).toEqual([]);
    expect(check(parts, webSteps("Leave **I had this before** on."))).toHaveLength(1);
  });

  test("words in the phone's sources do not prove a website step", () => {
    expect(labelProblems([article()], { phone: inApp('f("Close")'), web: none })).toHaveLength(1);
  });

  test("checks the labels in an answer too", () => {
    const questions = [{ question: "Again?", answer: "Select **Reopen**." }];
    expect(check('f("Close")', { questions })[0]).toContain('"Reopen"');
  });
});

const pictured = (step: number) => [
  article({
    web: {
      open: { label: "Open", path: "/app/accounts" },
      steps: ["Select **Close**."],
      pictures: { [step]: "The page, with Close marked." },
    },
  }),
];

describe("pictureProblems", () => {
  test("a step with both of its pictures is fine", () => {
    expect(
      pictureProblems(pictured(1), ["close-it-web-1-light.webp", "close-it-web-1-dark.webp"]),
    ).toEqual([]);
  });

  test("a missing picture and one no step shows are both named", () => {
    const problems = pictureProblems(pictured(1), ["close-it-web-1-light.webp", "old.webp"]);
    expect(problems.map((problem) => problem.article)).toEqual(["close-it", "old.webp"]);
    expect(problems[0]?.message).toContain("close-it-web-1-dark.webp is missing");
  });

  test("a picture for a step that is gone is refused", () => {
    expect(
      messages(
        pictureProblems(pictured(2), ["close-it-web-2-light.webp", "close-it-web-2-dark.webp"]),
      ),
    ).toEqual(["web: there is a picture for step 2, which does not exist"]);
  });
});

describe("sharedFilesUsedBy", () => {
  test("follows the app's imports, and theirs, and leaves the other app's words out", () => {
    const copy = ["home", "shared", "phoneOnly"].map((name) => ({
      path: `packages/copy/src/${name}.ts`,
      source: name === "home" ? 'import { A } from "./shared.js";' : "",
    }));
    const app = [{ path: "a.tsx", source: 'import { H } from "@flump/copy/home";' }];
    expect(sharedFilesUsedBy(app, copy).map((file) => file.path)).toEqual([
      "packages/copy/src/home.ts",
      "packages/copy/src/shared.ts",
    ]);
  });

  test("reads the words the calculation code holds for a form, through the area the app imports", () => {
    const engine = "packages/finance-engine/src";
    const shared = [
      { path: `${engine}/pots-entry.ts`, source: 'export { POT } from "./pots.js";' },
      { path: `${engine}/pots.ts`, source: 'export const POT = "Pot status";' },
      { path: `${engine}/other-entry.ts`, source: 'export const OTHER = "Other";' },
      {
        path: "packages/copy/src/pots.ts",
        source: 'import { POT } from "@flump/finance-engine/pots";',
      },
    ];
    const app = [{ path: "a.tsx", source: 'import { P } from "@flump/copy/pots";' }];
    const words = wordsInFiles(sharedFilesUsedBy(app, shared));
    expect(words.exact.has("Pot status")).toBe(true);
    expect(words.exact.has("Other")).toBe(false);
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

const pageText = (purpose: string, extra = "") =>
  `id: accounts\napp: web\nroute: /app/accounts\ntitle: A\nauth: required\npurpose: ${purpose}\nroute_file: a.tsx\nsections:\n  - id: list\n    component: a.tsx\n${extra}`;

describe("failuresSinceMain", () => {
  const roots: Array<string> = [];
  afterAll(() => {
    for (const root of roots) {
      rmSync(root, { recursive: true, force: true });
    }
  });

  const repoWith = (main: { articles: boolean }) => {
    const root = mkdtempSync(join(tmpdir(), "help-history-"));
    roots.push(root);
    const git = (...args: Array<string>) =>
      execFileSync(
        "git",
        [
          "-c",
          "user.name=t",
          "-c",
          "user.email=t@example.com",
          "-c",
          "commit.gpgsign=false",
          ...args,
        ],
        { cwd: root, stdio: "ignore" },
      );
    const write = (path: string, text: string) => {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    };
    const commit = (message: string) => {
      git("add", "-A");
      git("commit", "-q", "--allow-empty", "-m", message);
    };
    const accounts = "docs/system/functionality-map/pages/web/accounts.yaml";
    git("init", "-q");
    write("docs/system/functionality-map/index.yaml", "version: 1\nexcluded_routes: []\n");
    write("docs/system/value-map.yaml", "facts: []\nfigures: []\n");
    write(accounts, pageText("See them."));
    if (main.articles) {
      write(
        `${HELP_DIR}/articles.ts`,
        `export const HELP_ARTICLES = ${JSON.stringify([article()])};\n`,
      );
    }
    commit("main");
    const run = (articles = [article()]) =>
      failuresSinceMain({
        root,
        pages: loadFunctionalityMap(root).pages.map((entry) => entry.page),
        articles,
        leftOut: new Map(),
      });
    const markMain = () => git("update-ref", "refs/remotes/origin/main", "HEAD");
    return { run, commit, markMain, page: (text: string) => write(accounts, text) };
  };

  test("a page that changed fails until its article changes or a commit says it was checked", async () => {
    const repo = repoWith({ articles: true });
    repo.markMain();
    expect(await repo.run()).toEqual([]);
    repo.page(pageText("See and close them."));
    repo.commit("feat: close");
    expect((await repo.run())[0]).toContain("close-it: web/accounts.list changed");
    expect(await repo.run([article({ answer: "It shuts." })])).toEqual([]);
    repo.commit("docs: read it\n\nHelp-checked: close-it");
    expect(await repo.run()).toEqual([]);
  });

  test("a new section needs an article", async () => {
    const repo = repoWith({ articles: true });
    repo.markMain();
    repo.page(pageText("See them.", "  - id: extra\n    component: b.tsx\n"));
    expect((await repo.run())[0]).toContain("web/accounts.extra is new");
  });

  test("runs on the branch that adds the first articles, and says when main is not there", async () => {
    const repo = repoWith({ articles: false });
    expect(await repo.run()).toBe("no merge base");
    repo.markMain();
    expect(await repo.run()).toEqual([]);
  });
});

test("the article files load on their own, so the check can read main's copy of them", () => {
  const dir = join(repoRoot, HELP_DIR);
  const outside = readdirSync(dir)
    .filter((name) => !name.includes(".test.") && name !== "search.ts")
    .flatMap((name) => [
      ...readFileSync(join(dir, name), "utf8").matchAll(
        /^import (?!type )[^;]*from "(?!\.\/).*$/gm,
      ),
    ]);
  expect(outside).toEqual([]);
});
