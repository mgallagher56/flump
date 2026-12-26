import type { HelpArticle } from "../../packages/copy/src/help/article";
import type { CopyMap } from "./copy-map";
import type { CopyString } from "./copy-strings";

export type Proof =
  | { kind: "test"; path: string; has: string }
  | { kind: "code"; path: string; has: string }
  | { kind: "absent"; path: string; word: string }
  | { kind: "legal"; path: string; has: string }
  | { kind: "decision"; path: string; has: string }
  | { kind: "outside"; url: string; checked: string };

export interface Claim {
  id: string;
  fact: string;
  proof: Array<Proof>;
  lines: Array<string>;
  file: string;
}

interface NotClaims {
  reason: string;
  lines: Array<string>;
}

export interface ClaimsRecord {
  claims: Array<Claim>;
  notClaims: Array<NotClaims>;
}

export interface CopyLine {
  file: string;
  line: number;
  text: string;
}

export interface ClaimsRepoView {
  read: (path: string) => string | null;
  sourceFiles: (path: string) => Array<string>;
}

export interface ClaimProblem {
  rule:
    | "bad-entry"
    | "duplicate-id"
    | "no-proof"
    | "no-lines"
    | "proof-missing"
    | "sorted-twice"
    | "stale-line"
    | "unsorted";
  message: string;
}

const NOT_CLAIMS_FILE = "not-claims.yaml";

const MIN_WORDS = 3;

function words(text: string): Array<string> {
  return text
    .replaceAll("{…}", " ")
    .split(/\s+/)
    .filter((word) => /[A-Za-z0-9]/.test(word));
}

export function siteLineNeedsSorting(text: string): boolean {
  const isOnlyAQuestion = /^[^.!?]*\?$/.test(text.trim());
  return words(text).length >= MIN_WORDS && !isOnlyAQuestion;
}

const APP_PROMISE =
  /\b(?:encrypt\w*|train AI|advertising|refunds?|renews?|(?:always|stays?) free|free (?:during|to use|forever|plan)|has no limit|no (?:monthly|yearly) limit|nobody else|only you see|neither of you|stays? private|never (?:shares?|shown|merged|sees?|sent|sends?|names|your name|an account|the (?:details|figures|note))|sends nothing|does not (?:tell|save|send|store|share|give|move)|(?:nothing|none) (?:of yours|of theirs|it proposes|is saved until)|undo (?:this|the whole change) for|you can (?:stop|leave|cancel|disconnect|switch this off))\b/i;

export function appLineIsPromise(text: string): boolean {
  return words(text).length > MIN_WORDS && APP_PROMISE.test(text);
}

const HELP_STEP_CLAIM =
  /\b(?:Flump|we|our)\b|[£%\d]|\b(?:FCA|FSCS|HMRC|regulat\w*|authoris\w*|certif\w*|approved|secur\w*|protect\w*|guarantee\w*|insur\w*|trusted|award\w*|free)\b/i;

type HelpWays = Pick<HelpArticle, "phone" | "web">;

export function isHelpStep(
  articles: ReadonlyArray<HelpWays>,
  { file, text }: Pick<CopyLine, "file" | "text">,
): boolean {
  const isIn = ({ phone, web }: HelpWays) =>
    [phone, web].some(
      (way) => way?.steps.includes(text) || Object.values(way?.pictures ?? {}).includes(text),
    );
  return (
    /^packages\/copy\/src\/help\/[a-z]+Articles\.ts$/.test(file) &&
    articles.some(isIn) &&
    !HELP_STEP_CLAIM.test(text)
  );
}

type Fields = ReadonlyMap<string, unknown>;

function fieldsOf(entry: unknown): Fields {
  return new Map<string, unknown>(
    typeof entry === "object" && entry !== null ? Object.entries(entry) : [],
  );
}

function textOf(fields: Fields, key: string): string | null {
  const value = fields.get(key);
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  return typeof value === "string" && value.trim() ? value : null;
}

function strings(value: unknown): Array<string> | null {
  return Array.isArray(value) && value.every((item) => typeof item === "string") ? value : null;
}

const FILE_PROOFS = ["test", "code", "legal", "decision"] as const;

function parseProof(value: unknown): Proof | null {
  const fields = fieldsOf(value);
  const has = textOf(fields, "has");
  for (const kind of FILE_PROOFS) {
    const path = textOf(fields, kind);
    if (path && has) {
      return { kind, path, has };
    }
  }
  const path = textOf(fields, "absent");
  const word = textOf(fields, "word");
  if (path && word) {
    return { kind: "absent", path, word };
  }
  const url = textOf(fields, "outside");
  const checked = textOf(fields, "checked");
  if (url?.startsWith("https://") && checked && /^\d{4}-\d{2}-\d{2}$/.test(checked)) {
    return { kind: "outside", url, checked };
  }
  return null;
}

function parseYaml(text: string): { list: Array<unknown> } | { fault: string } {
  try {
    const list: unknown = Bun.YAML.parse(text);
    return Array.isArray(list) ? { list } : { fault: "is not a list" };
  } catch (error) {
    return { fault: `cannot be read: ${error instanceof Error ? error.message : String(error)}` };
  }
}

export function parseClaims(files: ReadonlyArray<readonly [string, string]>): {
  record: ClaimsRecord;
  problems: Array<ClaimProblem>;
} {
  const record: ClaimsRecord = { claims: [], notClaims: [] };
  const problems: Array<ClaimProblem> = [];
  const bad = (message: string) => problems.push({ rule: "bad-entry", message });
  for (const [file, text] of files) {
    const parsed = parseYaml(text);
    if ("fault" in parsed) {
      bad(`${file} ${parsed.fault}`);
      continue;
    }
    for (const [index, entry] of parsed.list.entries()) {
      const where = `${file}, entry ${index + 1}`;
      const fields = fieldsOf(entry);
      const lines = strings(fields.get("lines"));
      if (!lines) {
        bad(`${where} has no \`lines\` list`);
        continue;
      }
      if (file === NOT_CLAIMS_FILE) {
        const reason = textOf(fields, "reason");
        if (reason) {
          record.notClaims.push({ reason, lines });
        } else {
          bad(`${where} has no \`reason\``);
        }
        continue;
      }
      const id = textOf(fields, "id");
      const fact = textOf(fields, "fact");
      const proofs = fields.get("proof");
      if (!id || !fact) {
        bad(`${where} needs an \`id\` and a \`fact\``);
        continue;
      }
      const proof: Array<Proof> = [];
      for (const [at, item] of (Array.isArray(proofs) ? proofs : []).entries()) {
        const read = parseProof(item);
        if (read) {
          proof.push(read);
        } else {
          bad(
            `${file}: ${id}, proof ${at + 1} is not one of: test, code, legal or decision with \`has\`; absent with \`word\`; outside with \`checked\``,
          );
        }
      }
      record.claims.push({ id, fact, proof, lines, file });
    }
  }
  return { record, problems };
}

const SKIPPED = /\.(?:skip|todo|fixme)\b/;
const TAKES_ROWS_OR_A_CONDITION = /\.(?:each|skipIf|runIf)$/;

function isInSkippedGroup(before: string): boolean {
  let indent = Number.POSITIVE_INFINITY;
  for (const line of before.split("\n").reverse()) {
    const own = line.search(/\S/);
    if (own < 0 || own >= indent) {
      continue;
    }
    if (indent !== Number.POSITIVE_INFINITY && /^\s*describe\.(?:skip|todo)\b/.test(line)) {
      return true;
    }
    indent = own;
  }
  return false;
}

function hasRunningTest(file: string, title: string): "yes" | "no" | "skipped" {
  const source = file.replaceAll(/^[ \t]*\/\*[\s\S]*?\*\//gm, "");
  let found: "no" | "skipped" = "no";
  for (const quote of ['"', "'", "`"]) {
    const quoted = `${quote}${title}${quote}`;
    for (let at = source.indexOf(quoted); at >= 0; at = source.indexOf(quoted, at + 1)) {
      const before = source.slice(0, at).trimEnd();
      const call = [...before.matchAll(/^[ \t]*(?:it|test|describe)\b([.\w]*)/gm)].at(-1);
      const between = call && before.slice(call.index + call[0].length);
      const rowsThenTitle =
        TAKES_ROWS_OR_A_CONDITION.test(call?.[1] ?? "") && /[)`]\s*\($/.test(between ?? "");
      if (!call || (between !== "(" && !rowsThenTitle)) {
        continue;
      }
      if (
        !SKIPPED.test(call[1] ?? "") &&
        !isInSkippedGroup(source.slice(0, call.index) + call[0])
      ) {
        return "yes";
      }
      found = "skipped";
    }
  }
  return found;
}

const oneLine = (text: string) => text.replaceAll(/\s+/g, " ");

function proofFault(proof: Proof, repo: ClaimsRepoView): string | null {
  if (proof.kind === "outside") {
    return null;
  }
  if (proof.kind === "absent") {
    const files = repo.sourceFiles(proof.path);
    if (!files.length) {
      return `there is no source at ${proof.path}`;
    }
    const word = proof.word.toLowerCase();
    const holder = files.find((file) => repo.read(file)?.toLowerCase().includes(word));
    return holder ? `${holder} has "${proof.word}", which the fact says is not there` : null;
  }
  const source = repo.read(proof.path);
  if (source === null) {
    return `there is no file ${proof.path}`;
  }
  if (proof.kind === "test") {
    const state = hasRunningTest(source, proof.has);
    if (state === "yes") {
      return null;
    }
    return state === "skipped"
      ? `the test "${proof.has}" in ${proof.path} is skipped`
      : `${proof.path} has no test called "${proof.has}"`;
  }
  return oneLine(source).includes(oneLine(proof.has))
    ? null
    : `${proof.path} no longer says "${proof.has}"`;
}

function closest(text: string, candidates: ReadonlyArray<string>): string | undefined {
  const own = new Set(words(text.toLowerCase()));
  let best: { text: string; score: number } | undefined;
  for (const candidate of candidates) {
    const theirs = new Set(words(candidate.toLowerCase()));
    const shared = [...own].filter((word) => theirs.has(word)).length;
    const score = shared / Math.max(own.size, theirs.size, 1);
    if (score >= 0.5 && score > (best?.score ?? 0)) {
      best = { text: candidate, score };
    }
  }
  return best?.text;
}

export function unsortedLines(
  record: ClaimsRecord,
  toSort: ReadonlyArray<CopyLine>,
): Array<CopyLine> {
  const seen = new Set([
    ...record.claims.flatMap((claim) => claim.lines),
    ...record.notClaims.flatMap((group) => group.lines),
  ]);
  return toSort.filter((line) => {
    if (seen.has(line.text)) {
      return false;
    }
    seen.add(line.text);
    return true;
  });
}

export function validateClaims(input: {
  record: ClaimsRecord;
  copy: ReadonlySet<string>;
  toSort: ReadonlyArray<CopyLine>;
  repo: ClaimsRepoView;
}): Array<ClaimProblem> {
  const { record, copy, toSort, repo } = input;
  const problems: Array<ClaimProblem> = [];
  const ids = new Set<string>();
  const claimed = new Set<string>();
  const unsorted = unsortedLines(record, toSort);
  const unsortedTexts = unsorted.map((line) => line.text);

  const checkStale = (where: string, lines: ReadonlyArray<string>) => {
    for (const text of lines.filter((line) => !copy.has(line))) {
      const near = closest(text, unsortedTexts);
      problems.push({
        rule: "stale-line",
        message: `${where} holds a line the copy no longer has: "${text}"${near ? `. It may now read: "${near}". If so, check the proof still covers the new words` : ""}`,
      });
    }
  };

  for (const claim of record.claims) {
    const where = `${claim.file}: ${claim.id}`;
    if (ids.has(claim.id)) {
      problems.push({ rule: "duplicate-id", message: `${where} is used twice` });
    }
    ids.add(claim.id);
    if (!claim.proof.length) {
      problems.push({ rule: "no-proof", message: `${where} has no proof` });
    }
    if (!claim.lines.length) {
      problems.push({ rule: "no-lines", message: `${where} has no lines, so it can go` });
    }
    for (const proof of claim.proof) {
      const fault = proofFault(proof, repo);
      if (fault) {
        problems.push({ rule: "proof-missing", message: `${where}: ${fault}` });
      }
    }
    for (const line of claim.lines) {
      claimed.add(line);
    }
    checkStale(where, claim.lines);
  }

  const setAside = new Set<string>();
  for (const { reason, lines } of record.notClaims) {
    for (const line of lines) {
      if (claimed.has(line) || setAside.has(line)) {
        problems.push({
          rule: "sorted-twice",
          message: `${NOT_CLAIMS_FILE} lists "${line}", which is already sorted`,
        });
      }
      setAside.add(line);
    }
    checkStale(`${NOT_CLAIMS_FILE} (${reason})`, lines);
  }

  for (const { file, line, text } of unsorted) {
    problems.push({
      rule: "unsorted",
      message: `${file}:${line} "${text}" is not in the claims record`,
    });
  }
  return problems;
}

export function proofText(proof: Proof): string {
  switch (proof.kind) {
    case "outside":
      return `Web page, checked ${proof.checked}: ${proof.url}`;
    case "absent":
      return `Code: nothing in ${proof.path} has "${proof.word}"`;
    case "test":
      return `Test: "${proof.has}" (${proof.path})`;
    case "code":
      return `Code: ${proof.path} says "${proof.has}"`;
    case "legal":
      return `Legal text: "${proof.has}" (${proof.path})`;
    case "decision":
      return `Owner's decision: "${proof.has}" (${proof.path})`;
  }
}

export function withProof(map: CopyMap, claims: ReadonlyArray<Claim>): CopyMap {
  const byLine = Map.groupBy(
    claims.flatMap((claim, index) => claim.lines.map((line) => ({ line, index }))),
    ({ line }) => line,
  );
  return {
    ...map,
    claims: claims.map(({ fact, proof }) => ({ fact, proof: proof.map(proofText) })),
    texts: map.texts.map((text) => ({
      ...text,
      claims: (byLine.get(text.text) ?? []).map(({ index }) => index),
    })),
  };
}

export function copyLines(file: string, found: ReadonlyArray<CopyString>): Array<CopyLine> {
  return found.map(({ line, text }) => ({ file, line, text }));
}
