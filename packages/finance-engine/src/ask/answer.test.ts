import { describe, expect, it } from "vite-plus/test";
import { ASK_MAX_BLOCKS, checkAskAnswer, fillAskAnswer } from "./answer.js";
import type { AskAnswer, AskAnswerPiece } from "./answer.js";
import type { AskFigurePack } from "./figure-pack.js";

type Ready = Extract<AskFigurePack, { status: "ready" }>;

const BUDGET: Ready = {
  status: "ready",
  questionId: "budget-improve",
  slots: [
    { id: "left_over", kind: "money", value: 1742.5, sent: 1740 },
    { id: "line_1", kind: "label", value: "Gym", sent: "Lifestyle 2" },
    { id: "line_1_monthly", kind: "money", value: 42, sent: 40 },
  ],
  flags: { short: false },
};

const KEEP_TO: Ready = { ...BUDGET, questionId: "budget-keep-to" };

function para(...pieces: Array<AskAnswerPiece>): AskAnswer {
  return { blocks: [{ kind: "paragraph", pieces }] };
}

const GOOD = para(
  { text: "After everything goes out, " },
  { slot: "left_over" },
  { text: " is left each month. The largest line not marked Essential is " },
  { slot: "line_1" },
  { text: " at " },
  { slot: "line_1_monthly" },
  { text: "." },
);

function items(n: number): Array<Array<AskAnswerPiece>> {
  return Array.from({ length: n }, () => [{ text: "Fine." }]);
}

describe("checkAskAnswer", () => {
  it("passes an answer whose figures all come from slots", () => {
    expect(checkAskAnswer(GOOD, BUDGET)).toEqual({ ok: true });
  });

  it("refuses a slot the pack does not have", () => {
    expect(checkAskAnswer(para({ text: "You have " }, { slot: "income" }), BUDGET)).toEqual({
      ok: false,
      reason: "unknown-slot",
      detail: "income",
    });
  });

  it.each([
    ["a digit", "About 40 goes on it.", "4"],
    ["a pound sign", "About £ forty.", "£"],
    ["a percent sign", "It is 75 % of it.", "7"],
    ["an amount word", "Nearly a thousand goes out.", "thousand"],
    ["a large number word", "Some forty a month.", "forty"],
    ["a fraction word", "Half of it is housing.", "Half"],
    ["a plural fraction", "Two thirds of your income.", "thirds"],
    // NFKC folds "½" to "1⁄2", so the digit is what is caught.
    ["a fraction character", "About ½ goes on it.", "1"],
    ["a thousands shorthand", "About five k a month.", "k"],
    ["a dozen", "A dozen lines.", "dozen"],
    ["a quarter", "A quarter goes on it.", "quarter"],
    ["a third", "A third goes on it.", "third"],
    ["a fifth", "A fifth goes on it.", "fifth"],
    ["a tenth", "A tenth goes on it.", "tenth"],
  ])("refuses %s in the model's own text", (_name, text, detail) => {
    expect(checkAskAnswer(para({ text }), BUDGET)).toEqual({
      ok: false,
      reason: "number-in-text",
      detail,
    });
  });

  it("allows a digit inside a slot's sent label, since the model never wrote it", () => {
    // "Lifestyle 2" is the sent label; only the model's text pieces are checked for numbers.
    expect(checkAskAnswer(para({ text: "One line is " }, { slot: "line_1" }), BUDGET)).toEqual({
      ok: true,
    });
  });

  it("reads hidden characters and odd spacing as the words they show", () => {
    expect(checkAskAnswer(para({ text: "That is too\u00a0much." }), BUDGET)).toMatchObject({
      reason: "judgement-words",
    });
    expect(checkAskAnswer(para({ text: "It sh\u200bould go." }), BUDGET)).toMatchObject({
      reason: "judgement-words",
    });
    expect(checkAskAnswer(para({ text: "Stop  paying for it." }), BUDGET)).toMatchObject({
      reason: "question-words",
    });
    // A full-width digit folds to an ordinary one.
    expect(checkAskAnswer(para({ text: "About \uff14 lines." }), BUDGET)).toMatchObject({
      reason: "number-in-text",
    });
  });

  it("removes combining marks left after folding, and reads a number split over two pieces", () => {
    expect(checkAskAnswer(para({ text: "It sh\u034fould go." }), BUDGET)).toMatchObject({
      reason: "judgement-words",
    });
    expect(checkAskAnswer(para({ text: "Some twen" }, { text: "ty lines." }), BUDGET)).toEqual({
      ok: false,
      reason: "number-in-text",
      detail: "twenty",
    });
    // A slot between two pieces is a break, and so is the end of a block: neither "hal" + slot +
    // "f" nor a block ending "twen" before one starting "ty" reads as a number.
    expect(
      checkAskAnswer(para({ text: "hal" }, { slot: "line_1" }, { text: "f" }), BUDGET),
    ).toEqual({ ok: true });
    const twoBlocks: AskAnswer = {
      blocks: [
        { kind: "paragraph", pieces: [{ text: "Look at twen" }] },
        { kind: "paragraph", pieces: [{ text: "ty." }] },
      ],
    };
    expect(checkAskAnswer(twoBlocks, BUDGET)).toEqual({ ok: true });
  });

  it("reads text pieces either side of a slot-free gap as one run of words", () => {
    // "That sh" + "ould go." shows as "That should go." on screen.
    expect(checkAskAnswer(para({ text: "That sh" }, { text: "ould go." }), BUDGET)).toMatchObject({
      reason: "judgement-words",
    });
  });

  it("allows small counting words", () => {
    expect(checkAskAnswer(para({ text: "Two lines are not marked Essential." }), BUDGET)).toEqual({
      ok: true,
    });
  });

  it("refuses advice wording from the shared lexicon", () => {
    expect(checkAskAnswer(para({ text: "We recommend a review." }), BUDGET)).toMatchObject({
      ok: false,
      reason: "advice-words",
    });
  });

  it("refuses words that judge the person's money", () => {
    expect(
      checkAskAnswer(para({ text: "That is too much on " }, { slot: "line_1" }), BUDGET),
    ).toEqual({ ok: false, reason: "judgement-words", detail: "too much" });
  });

  it.each([BUDGET, KEEP_TO])("refuses the ideas words on $questionId", (pack) => {
    const pension = para({ text: "You could pay more into a pension than " }, { slot: "line_1" });
    expect(checkAskAnswer(pension, pack)).toEqual({
      ok: false,
      reason: "question-words",
      detail: "pension",
    });
    expect(checkAskAnswer(para({ text: "Most people do this." }), pack)).toEqual({
      ok: false,
      reason: "question-words",
      detail: "Most people",
    });
    // Word boundaries: "funds" is refused, "refund" is not.
    expect(checkAskAnswer(para({ text: "Move some funds." }), pack)).toEqual({
      ok: false,
      reason: "question-words",
      detail: "funds",
    });
    expect(checkAskAnswer(para({ text: "You could check for a refund." }), pack)).toEqual({
      ok: true,
    });
  });

  it("allows the ideas framing and the words the old budget question refused", () => {
    const idea = para(
      { text: "You could set your own limit for " },
      { slot: "line_1" },
      { text: ". One option is to cut or trim a regular payment, and spend less there." },
    );
    expect(checkAskAnswer(idea, BUDGET)).toEqual({ ok: true });
  });

  it("reads the ideas words on the model's own text only, never on a slot's sent value", () => {
    // Packs never send a debt-like line or a typed name, so this slot is made by hand: its sent
    // value holds "Loans", an ideas word that is in neither the advice nor the judgement list.
    const LOANS_SLOT: Ready = {
      ...BUDGET,
      slots: [{ id: "category_1", kind: "label", value: "Loans", sent: "Loans" }],
    };
    expect(
      checkAskAnswer(
        para({ text: "It may be worth looking at " }, { slot: "category_1" }),
        LOANS_SLOT,
      ),
    ).toEqual({ ok: true });
    // The same word written by the model is refused.
    expect(
      checkAskAnswer(para({ text: "Loans sit in " }, { slot: "category_1" }), LOANS_SLOT),
    ).toEqual({ ok: false, reason: "question-words", detail: "Loans" });
  });

  it.each([
    "You could set a weekly allowance for ",
    "One benefit of tracking is seeing ",
    "You could start a holiday fund beside ",
    "A line of interest is ",
    "Council\u00a0tax is a bill, like ",
    "Your council  tax sits apart from ",
  ])("passes the everyday wording %j", (text) => {
    expect(checkAskAnswer(para({ text }, { slot: "line_1" }), BUDGET)).toEqual({ ok: true });
  });

  it("refuses a number before any fenced word: zero per cent interest never reaches the word list", () => {
    expect(checkAskAnswer(para({ text: "A 0% interest deal." }), BUDGET)).toEqual({
      ok: false,
      reason: "number-in-text",
      detail: "0",
    });
  });

  it("reads a label slot as its words, so advice built round a label is caught", () => {
    const ISA: Ready = {
      ...BUDGET,
      slots: [{ id: "account", kind: "label", value: "My ISA", sent: "ISA" }],
    };
    expect(
      checkAskAnswer(para({ text: "Move money into your " }, { slot: "account" }), ISA),
    ).toMatchObject({
      ok: false,
      reason: "advice-words",
    });
    // Each block is its own line: words in two blocks are never read as one sentence.
    const twoBlocks: AskAnswer = {
      blocks: [
        { kind: "paragraph", pieces: [{ text: "Move on to the next part." }] },
        { kind: "paragraph", pieces: [{ slot: "account" }, { text: " is one account." }] },
      ],
    };
    expect(checkAskAnswer(twoBlocks, ISA)).toEqual({ ok: true });
  });

  it("reads an amount slot as a figure, not as its number", () => {
    const pieces = para({ slot: "left_over" }, { text: " is left." });
    expect(checkAskAnswer(pieces, BUDGET)).toEqual({ ok: true });
  });

  it.each([
    "That is overspending.",
    "It is over-spend territory.",
    "It overspends.",
    "A wasteful line.",
    "Not responsible.",
    "Some people fall behind.",
    "No guilt here.",
    "An unhealthy budget.",
    "You can afford it.",
    "That should go.",
    "You need to look.",
    "Better off renting.",
    "An overspend.",
    "Irresponsible.",
    "Some fall behind.",
    "Healthy.",
    "Guilt.",
    "It can afford it.",
  ])("refuses judgement in %j", (text) => {
    expect(checkAskAnswer(para({ text }), BUDGET)).toMatchObject({
      ok: false,
      reason: "judgement-words",
    });
  });

  it.each([
    ["About a pound.", "pound"],
    ["Ten per cent of it.", "per cent"],
    ["Ten percent of it.", "percent"],
    ["Two pounds.", "pounds"],
  ])("refuses the amount word in %j", (text, detail) => {
    expect(checkAskAnswer(para({ text }), BUDGET)).toEqual({
      ok: false,
      reason: "number-in-text",
      detail,
    });
  });

  it("refuses an empty answer", () => {
    expect(checkAskAnswer({ blocks: [] }, BUDGET)).toEqual({
      ok: false,
      reason: "empty",
      detail: "no text",
    });
    expect(checkAskAnswer(para({ text: "  " }), BUDGET)).toMatchObject({
      ok: false,
      reason: "empty",
    });
  });

  it("refuses an answer over the block limit, and passes one at it", () => {
    const block = { kind: "paragraph" as const, pieces: [{ text: "Fine." }] };
    const atLimit = { blocks: Array.from({ length: ASK_MAX_BLOCKS }, () => block) };
    expect(checkAskAnswer(atLimit, BUDGET)).toEqual({ ok: true });
    expect(checkAskAnswer({ blocks: [...atLimit.blocks, block] }, BUDGET)).toEqual({
      ok: false,
      reason: "too-long",
      detail: "9 blocks, 45 characters",
    });
  });

  it("refuses text over the character limit, and passes text at it", () => {
    // 1,200 characters is the limit: 1,200 letters pass, 1,201 do not.
    expect(checkAskAnswer(para({ text: "a".repeat(1200) }), BUDGET)).toEqual({ ok: true });
    expect(checkAskAnswer(para({ text: "a".repeat(1201) }), BUDGET)).toMatchObject({
      ok: false,
      reason: "too-long",
    });
  });

  it("refuses a list over the item limit, and passes one at it", () => {
    expect(checkAskAnswer({ blocks: [{ kind: "list", items: items(6) }] }, BUDGET)).toEqual({
      ok: true,
    });
    expect(checkAskAnswer({ blocks: [{ kind: "list", items: items(7) }] }, BUDGET)).toMatchObject({
      ok: false,
      reason: "too-long",
    });
    // Six paragraphs are not a list: the item limit is for lists only.
    const paras = Array.from({ length: 7 }, () => ({
      kind: "paragraph" as const,
      pieces: [{ text: "Fine." }],
    }));
    expect(checkAskAnswer({ blocks: paras }, BUDGET)).toEqual({ ok: true });
  });

  it("checks list items too", () => {
    const list: AskAnswer = {
      blocks: [{ kind: "list", items: [[{ text: "Fine." }], [{ text: "About 12 lines." }]] }],
    };
    expect(checkAskAnswer(list, BUDGET)).toMatchObject({ ok: false, reason: "number-in-text" });
  });
});

describe("fillAskAnswer", () => {
  it("puts Flump's exact figure and the person's own line name in each slot, with what was sent", () => {
    expect(fillAskAnswer(GOOD, BUDGET)).toEqual([
      {
        kind: "paragraph",
        pieces: [
          { text: "After everything goes out, " },
          { slot: "left_over", kind: "money", value: 1742.5, sent: 1740 },
          { text: " is left each month. The largest line not marked Essential is " },
          { slot: "line_1", kind: "label", value: "Gym", sent: "Lifestyle 2" },
          { text: " at " },
          { slot: "line_1_monthly", kind: "money", value: 42, sent: 40 },
          { text: "." },
        ],
      },
    ]);
  });

  it("fills list items", () => {
    const list: AskAnswer = {
      blocks: [{ kind: "list", items: [[{ slot: "line_1" }, { text: " a month" }]] }],
    };
    expect(fillAskAnswer(list, BUDGET)).toEqual([
      {
        kind: "list",
        items: [
          [
            { slot: "line_1", kind: "label", value: "Gym", sent: "Lifestyle 2" },
            { text: " a month" },
          ],
        ],
      },
    ]);
  });

  it("throws on a slot the pack does not have", () => {
    expect(() => fillAskAnswer(para({ slot: "nope" }), BUDGET)).toThrow("Unknown slot nope");
  });
});
