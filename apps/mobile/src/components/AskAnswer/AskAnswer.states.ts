import type { AskShownBlock } from "@flump/api-contract";
import type { AskAnswerProps } from "./AskAnswer";

/**
 * A budget ideas answer as the backend sends it: Flump's words around slots holding the person's
 * exact figures (`value`) and the rounded ones the model was given (`sent`). Left over is 412.37
 * exactly and was sent as 410; the label slot is never listed under what was sent.
 */
export const ASK_ANSWER_BLOCKS: ReadonlyArray<AskShownBlock> = [
  {
    kind: "paragraph",
    pieces: [
      { text: "You have " },
      { slot: "left_over", kind: "money", value: 412.37, sent: 410 },
      { text: " left over each month." },
    ],
  },
  {
    kind: "list",
    items: [
      [
        { text: "You could set your own limit for " },
        { slot: "category_2_label", kind: "label", value: "Eating out", sent: "Category 2" },
        { text: ", now " },
        { slot: "category_2_monthly", kind: "money", value: 180, sent: 180 },
        { text: " a month." },
      ],
      [
        { text: "It may be worth looking at the " },
        { slot: "not_essential_share", kind: "percent", value: 22.5, sent: 23 },
        { text: " not marked Essential." },
      ],
    ],
  },
];

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const askAnswerStates = {
  /** An answer with a paragraph, a list and what was sent. */
  answer: { blocks: ASK_ANSWER_BLOCKS, onAskAnother: () => {}, onReport: () => {} },
  /** From a backend that does not send `sent` yet: nothing listed under what was sent. */
  nothingSent: {
    blocks: [
      {
        kind: "paragraph",
        pieces: [
          { text: "You have " },
          { slot: "left_over", kind: "money", value: 412.37, sent: null },
          { text: " left over each month." },
        ],
      },
    ],
    onAskAnother: () => {},
    onReport: () => {},
  },
} satisfies Record<string, AskAnswerProps>;
