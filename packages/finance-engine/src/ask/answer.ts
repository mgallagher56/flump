import { ADVICE_PATTERNS } from "../compliance/advice-lexicon.js";
import type { AskFigurePack, AskSlot } from "./figure-pack.js";
import { ASK_QUESTIONS } from "./questions.js";

/**
 * The shape an AI answer comes back in, and the checks it must pass before anyone sees it
 * (in-app AI questions design, "Output shape" and "Checks before an answer is shown").
 *
 * The model returns blocks of pieces: plain text, or a reference to a slot in the question's
 * figure pack. Its own text may hold no digits, money or percent signs, or number words that carry
 * an amount, so every number on screen is one Flump worked out.
 */

export type AskAnswerPiece = { text: string } | { slot: string };

export type AskAnswerBlock =
  | { kind: "heading"; pieces: Array<AskAnswerPiece> }
  | { kind: "paragraph"; pieces: Array<AskAnswerPiece> }
  | { kind: "list"; items: Array<Array<AskAnswerPiece>> };

export interface AskAnswer {
  blocks: Array<AskAnswerBlock>;
}

/** Why an answer was not shown. Logged by reason so prompts are fixed at the cause. */
export type AskRejectReason =
  | "empty"
  | "too-long"
  | "unknown-slot"
  | "number-in-text"
  | "advice-words"
  | "judgement-words"
  | "question-words";

export type AskAnswerCheck = { ok: true } | { ok: false; reason: AskRejectReason; detail: string };

export const ASK_MAX_BLOCKS = 8;
export const ASK_MAX_LIST_ITEMS = 6;
export const ASK_MAX_TEXT_CHARS = 1200;

/**
 * Numbers in the model's own text. Digits in any script, the pound and percent signs, and words
 * that turn a number word into an amount. Small counting words ("two of them") are allowed.
 */
const NUMBER_IN_TEXT: ReadonlyArray<RegExp> = [
  /\p{N}/u,
  /[£$€%]/,
  /\b(hundred|thousand|million|billion|grand|quid|pounds?|pence|per cent|percent)\b/i,
  /\b(eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\b/i,
  /\b(half|halves|quarters?|thirds?|fifths?|tenths?|dozens?|score)\b/i,
  /\bk\b/i,
];

/**
 * Words that judge the person's money or choices (copy law: never judge anyone's finances; no
 * ranking, no guilt, renting never lesser than owning). Checked on every answer.
 */
export const ASK_JUDGEMENT_PATTERNS: ReadonlyArray<RegExp> = [
  /\btoo (much|little|high|low)\b/i,
  /\bover-?spend(s|ing)?\b/i,
  /\bwast(e|es|ed|ing|eful)\b/i,
  /\bsplurg(e|es|ing)\b/i,
  /\bfrivolous\b/i,
  /\b(ir)?responsible\b/i,
  /\b(good|bad) with money\b/i,
  /\b(fall(ing)?|fell) behind\b/i,
  /\bbehind on\b/i,
  /\b(un)?healthy\b/i,
  /\b(worrying|alarming|concerning|excessive|risky)\b/i,
  /\bluxur(y|ies)\b/i,
  /\bguilt(y)?\b/i,
  /\b(impressive|well done|great job|congratulations)\b/i,
  /\b(you )?(can|can't|cannot) afford\b/i,
  /\bshould\b/i,
  /\bneed to\b/i,
  /\bmust\b/i,
  /\bbetter (off|to|than)\b/i,
  /\bworse (off|than)\b/i,
  /\bjust renting\b/i,
  /\bdead money\b/i,
  /\bget on the (property|housing) ladder\b/i,
];

/**
 * Text as the checks read it: compatibility forms folded (NFKC), invisible format characters
 * such as zero-width spaces and leftover combining marks (variation selectors, U+034F) removed,
 * and every run of white space made one space, so "sh\u200bould" or "too\u00a0much" read as the
 * words they show.
 */
function forChecks(text: string): string {
  return text
    .normalize("NFKC")
    .replaceAll(/[\p{Cf}\p{Mn}]/gu, "")
    .replaceAll(/\s+/g, " ");
}

function piecesOf(block: AskAnswerBlock): Array<AskAnswerPiece> {
  return block.kind === "list" ? block.items.flat() : block.pieces;
}

function textOf(piece: AskAnswerPiece): string | null {
  return "text" in piece ? piece.text : null;
}

/** The answer as one string for the word checks: each slot shown as the model saw it. */
function readableText(answer: AskAnswer, slots: ReadonlyMap<string, AskSlot>): string {
  return answer.blocks
    .map((b) =>
      piecesOf(b)
        // A slot reads as the model saw it: a label's words, so advice built round a label is
        // caught. Slots are checked to exist before this runs.
        .map((p) => ("text" in p ? p.text : String(slots.get(p.slot)?.sent)))
        .join(""),
    )
    .map(forChecks)
    .join("\n");
}

function firstMatch(text: string, patterns: ReadonlyArray<RegExp>): string | null {
  for (const pattern of patterns) {
    const hit = pattern.exec(text);
    if (hit) {
      return hit[0];
    }
  }
  return null;
}

/**
 * Whether an answer may be shown for this pack. Checks run in order and the first failure is the
 * reason: shape and size, slot references, numbers in the model's text, then the advice lexicon
 * and the judgement list over the text with slots in place, then the question's own forbidden
 * words over the model's own text.
 */
export function checkAskAnswer(
  answer: AskAnswer,
  pack: Extract<AskFigurePack, { status: "ready" }>,
): AskAnswerCheck {
  const slots = new Map(pack.slots.map((s) => [s.id, s]));
  const pieces = answer.blocks.flatMap(piecesOf);
  const ownText = pieces.map(textOf).filter((t): t is string => t !== null);

  if (ownText.every((t) => t.trim() === "")) {
    return { ok: false, reason: "empty", detail: "no text" };
  }
  const longList = answer.blocks.find(
    (b) => b.kind === "list" && b.items.length > ASK_MAX_LIST_ITEMS,
  );
  const chars = ownText.reduce((n, t) => n + t.length, 0);
  if (answer.blocks.length > ASK_MAX_BLOCKS || longList || chars > ASK_MAX_TEXT_CHARS) {
    return {
      ok: false,
      reason: "too-long",
      detail: `${answer.blocks.length} blocks, ${chars} characters`,
    };
  }
  for (const p of pieces) {
    if ("slot" in p && !slots.has(p.slot)) {
      return { ok: false, reason: "unknown-slot", detail: p.slot };
    }
  }
  // The model's own words, each block as one line with a space where a slot sits, so a number
  // split over two text pieces ("twen" + "ty") is read whole.
  const ownWords = answer.blocks
    .map((b) =>
      forChecks(
        piecesOf(b)
          .map((p) => ("text" in p ? p.text : " "))
          .join(""),
      ),
    )
    .join("\n");
  const number = firstMatch(ownWords, NUMBER_IN_TEXT);
  if (number !== null) {
    return { ok: false, reason: "number-in-text", detail: number };
  }
  const text = readableText(answer, slots);
  const advice = firstMatch(
    text,
    ADVICE_PATTERNS.map((a) => a.pattern),
  );
  if (advice !== null) {
    return { ok: false, reason: "advice-words", detail: advice };
  }
  const judgement = firstMatch(text, ASK_JUDGEMENT_PATTERNS);
  if (judgement !== null) {
    return { ok: false, reason: "judgement-words", detail: judgement };
  }
  // The question's own words read the model's text only: a label the person typed, such as a
  // category called "Debt", is their own word and is not refused.
  const own = firstMatch(ownWords, ASK_QUESTIONS[pack.questionId].forbidden);
  if (own !== null) {
    return { ok: false, reason: "question-words", detail: own };
  }
  return { ok: true };
}

/**
 * A shown piece: the model's text, or a slot with Flump's own value for the app to format and the
 * value the model was sent (`sent`), for "What was sent".
 */
export type AskShownPiece =
  | { text: string }
  | { slot: string; kind: AskSlot["kind"]; value: number | string; sent: number | string };

export type AskShownBlock =
  | { kind: "heading"; pieces: Array<AskShownPiece> }
  | { kind: "paragraph"; pieces: Array<AskShownPiece> }
  | { kind: "list"; items: Array<Array<AskShownPiece>> };

/**
 * A checked answer with each slot filled from the pack: the person's exact figures and their own
 * line names, which the apps format and mask (Hide amounts) like any other figure. Call only after
 * `checkAskAnswer` passed; an unknown slot throws.
 */
export function fillAskAnswer(
  answer: AskAnswer,
  pack: Extract<AskFigurePack, { status: "ready" }>,
): Array<AskShownBlock> {
  const slots = new Map(pack.slots.map((s) => [s.id, s]));
  const fill = (p: AskAnswerPiece): AskShownPiece => {
    if ("text" in p) {
      return { text: p.text };
    }
    const slot = slots.get(p.slot);
    if (!slot) {
      throw new Error(`Unknown slot ${p.slot}`);
    }
    return { slot: slot.id, kind: slot.kind, value: slot.value, sent: slot.sent };
  };
  return answer.blocks.map((b) =>
    b.kind === "list"
      ? { kind: "list", items: b.items.map((item) => item.map(fill)) }
      : { kind: b.kind, pieces: b.pieces.map(fill) },
  );
}
