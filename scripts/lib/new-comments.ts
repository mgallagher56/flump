import ts from "@typescript/typescript6";

type CommentKind = "tool" | "tax source" | "hand working" | "shared export" | "refused";

export interface FoundComment {
  text: string;
  line: number;
  kind: CommentKind;
}

const CODE_FILE = /\.(?:[cm]?[jt]s|[jt]sx)$/;
const NOT_OURS = /^(?:\.agents|\.claude\/skills|patches|docs)\/|\/(?:generated|styled-system)\//;
const DISPLAY_FILE = /\.(?:stories|states)\.tsx?$/;
const TEST_FILE = /\.(?:test|spec)\.|\/(?:e2e|test|testing|testUtils|__fixtures__)\//;
const SHARED_SOURCE = /^packages\/[^/]+\/src\//;

const TOOL_WORDS = [
  "oxlint-(?:disable|enable)",
  "eslint-(?:disable|enable)",
  "@ts-(?:expect-error|ignore|nocheck|check)",
  "oxfmt-ignore",
  "prettier-ignore",
  "biome-ignore",
  "nosemgrep",
  "gitleaks[:]allow",
  "@(?:vitest|jest)-environment",
  "@vite-ignore",
  "webpackChunkName",
  "[#@]__(?:PURE|NO_SIDE_EFFECTS)__",
  "Stryker (?:disable|restore)",
  "(?:v8|c8|istanbul) ignore",
  String.raw`@jsx(?:Runtime|ImportSource|Frag)?\b`,
  String.raw`@deprecated\b`,
  String.raw`@(?:public|internal|lintignore)\s*\*/`,
];
const TOOL = new RegExp(`^(?://+|/\\*+)[\\s*]*(?:${TOOL_WORDS.join("|")})|^///\\s*<reference`);

const TAX_SOURCE =
  /\b(?:gov|GOV)\.(?:uk|UK|scot|SCOT|wales|WALES)\b|\bHMRC [A-Z]{2,6}\d{4,6}\b|\b(?:ITA|ITEPA|ITTOIA|TCGA|TMA|TIOPA|SSCBA|SSAA|CAA|FA|IHTA|VATA) ?(?:19|20)\d\d\b|\bSI (?:19|20)\d\d\/\d+|\b(?:Act|Regulations) (?:19|20)\d\d\b/;
const NUMBER = String.raw`[£(]*\.?\d[\d,.]*[%)]*`;
const SUM = new RegExp(
  String.raw`${NUMBER}(?:\s+(?:[-+/−]|at|of|plus|minus|less|times|divided by)\s+|\s*[*x×÷]\s*)${NUMBER}`,
);
const RESULT = new RegExp(String.raw`(?:=|\bis\b)[^\d.]*${NUMBER}`);
const MONEY_RESULT = new RegExp(String.raw`=\s*-?(?:£${NUMBER}|[\d.]+%)`);
const NUMBERS_WORKED = /(?:^|[\s£(|/-])\d[^=]*[^=!<>]=\s*[-£(|]*\d/;
const MONEY_ANSWER = /\bis\s+£\(?\.?\d/;
const MONEY_WORDS = /\b(?:at|of|on|for|over|less|plus|minus|times)\b/;
const countOf = (words: string, pattern: RegExp) => words.split(pattern).length - 1;

function isMoneyWorked(words: string): boolean {
  const working = words.split(MONEY_ANSWER).slice(0, -1).join(" ");
  return (
    /£\(?\.?\d/.test(working) && MONEY_WORDS.test(working) && countOf(working, /\d[\d,.]*/) > 1
  );
}

const isHandWorking = (words: string) =>
  NUMBERS_WORKED.test(words) ||
  MONEY_RESULT.test(words) ||
  (/\b(?:By|Worked by) hand\b/.test(words) && countOf(words, /\d[\d,.]*/) > 1) ||
  (SUM.test(words) && (RESULT.test(words) || /[£%]/.test(words))) ||
  isMoneyWorked(words);

export function readsComments(path: string): boolean {
  return CODE_FILE.test(path) && !NOT_OURS.test(path);
}

const isTestFile = (path: string) => TEST_FILE.test(path);

const isSharedSource = (path: string) =>
  SHARED_SOURCE.test(path) && !DISPLAY_FILE.test(path) && !isTestFile(path);

function scriptKind(path: string): ts.ScriptKind {
  if (/\.[jt]sx$/.test(path)) {
    return ts.ScriptKind.TSX;
  }
  return /\.[cm]?js$/.test(path) ? ts.ScriptKind.JS : ts.ScriptKind.TS;
}

function describesExport(token: ts.Node): boolean {
  const start = token.getFullStart();
  let node = token;
  while (!ts.isSourceFile(node.parent) && node.parent.getFullStart() === start) {
    node = node.parent;
  }
  const ownsComment =
    ts.isStatement(node) ||
    ts.isTypeElement(node) ||
    ts.isClassElement(node) ||
    ts.isEnumMember(node) ||
    ts.isObjectLiteralElementLike(node);
  if (!ownsComment) {
    return false;
  }
  while (!ts.isSourceFile(node.parent)) {
    node = node.parent;
    if (ts.isBlock(node)) {
      return false;
    }
  }
  return (
    ts.canHaveModifiers(node) &&
    (ts.getModifiers(node) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
  );
}

function kindOf(path: string, text: string, token: ts.Node): CommentKind {
  if (TOOL.test(text)) {
    return "tool";
  }
  if (TAX_SOURCE.test(text)) {
    return "tax source";
  }
  if (isTestFile(path) && isHandWorking(text.replaceAll(/\s*\n\s*(?:\/\/|\*)?\s*/g, " "))) {
    return "hand working";
  }
  const oneLineDoc = text.startsWith("/**") && !text.includes("\n");
  if (oneLineDoc && isSharedSource(path) && describesExport(token)) {
    return "shared export";
  }
  return "refused";
}

export function commentsIn(path: string, source: string): Array<FoundComment> {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, scriptKind(path));
  const lineOf = (position: number) => file.getLineAndCharacterOfPosition(position).line + 1;
  const found: Array<{ text: string; line: number; lastLine: number; token: ts.Node }> = [];

  const readBefore = (token: ts.Node) => {
    const start = token.getFullStart();
    const ranges = new Map(
      [
        ...(ts.getTrailingCommentRanges(source, start) ?? []),
        ...(ts.getLeadingCommentRanges(source, start) ?? []),
      ].map((range) => [range.pos, range]),
    );
    let previous: (typeof found)[number] | undefined;
    for (const { pos, end } of ranges.values()) {
      const text = source.slice(pos, end);
      const line = lineOf(pos);
      const joins =
        text.startsWith("//") &&
        previous?.text.startsWith("//") &&
        !TOOL.test(previous.text) &&
        !TOOL.test(text) &&
        line === previous.lastLine + 1;
      if (previous && joins) {
        previous.text += `\n${text}`;
        previous.lastLine = line;
      } else {
        previous = { text, line, lastLine: lineOf(end), token };
        found.push(previous);
      }
    }
  };

  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node)) {
      return;
    }
    const children = node.getChildren(file).filter((child) => !ts.isJSDoc(child));
    if (children.length === 0 && node.kind !== ts.SyntaxKind.SyntaxList) {
      readBefore(node);
    }
    children.forEach(visit);
  };
  visit(file);
  return found.map(({ text, line, token }) => ({ text, line, kind: kindOf(path, text, token) }));
}

export interface FileChange {
  path: string;
  before: string;
  after: string;
  oldPath?: string;
}

export interface CommentChange {
  added: Array<{ path: string; line: number; text: string }>;
  rise: number;
}

const wordsOf = (text: string) => text.replaceAll(/[\s/*]+/g, " ").trim();

const linesOfWords = (text: string) =>
  text.split("\n").filter((line) => wordsOf(line) !== "").length;

const refused = (path: string, source: string) =>
  readsComments(path) ? commentsIn(path, source).filter((c) => c.kind === "refused") : [];

const takeClosest = (counts: Array<number>, wanted: number) => {
  const same = counts.indexOf(wanted);
  return counts.splice(same === -1 ? counts.length - 1 : same, 1)[0] ?? 0;
};

export function commentChange(changes: ReadonlyArray<FileChange>): CommentChange {
  const old = new Map<string, Array<number>>();
  let rise = 0;
  for (const { path, oldPath, before } of changes) {
    for (const { text } of refused(oldPath ?? path, before)) {
      const words = wordsOf(text);
      old.set(words, [...(old.get(words) ?? []), linesOfWords(text)]);
      rise -= linesOfWords(text);
    }
  }
  const added: CommentChange["added"] = [];
  for (const { path, after } of changes) {
    for (const { text, line } of refused(path, after)) {
      const linesBefore = takeClosest(old.get(wordsOf(text)) ?? [], linesOfWords(text));
      rise += linesOfWords(text);
      if (linesOfWords(text) > linesBefore) {
        added.push({ path, line, text });
      }
    }
  }
  return { added, rise };
}
