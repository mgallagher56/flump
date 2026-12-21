import { ASK_COPY, slotLabel } from "@flump/api-contract";
import type { AskShownBlock, AskShownPiece } from "@flump/api-contract";
import { Button, Money, Num } from "@repo/ui";
import type { FC } from "react";
import { askAnswerRecipe } from "./AskAnswer.styles";

type SlotPiece = Extract<AskShownPiece, { slot: string }>;

/** Whole pounds without pence, anything else to the penny. */
const penceFor = (value: number): 0 | 2 => (Number.isInteger(value) ? 0 : 2);

/**
 * A percent to as many places as it has, at most two: 62%, 62.5%, 62.25%. Counted in whole
 * hundredths, so a value binary floating point cannot hold exactly (1.1 * 10 is 11.000000000000002)
 * keeps its one place.
 */
const placesFor = (value: number): 0 | 1 | 2 => {
  const hundredths = Math.round(Math.abs(value) * 100);
  if (hundredths % 100 === 0) {
    return 0;
  }
  return hundredths % 10 === 0 ? 1 : 2;
};

/**
 * One filled slot: amounts and percents through the shared figure components (en-GB, tabular,
 * and masked wherever those components mask), months and labels as plain words.
 */
const Slot: FC<{ piece: SlotPiece; figureClass: string }> = ({ piece, figureClass }) => {
  const { kind, value } = piece;
  if (kind === "money" && typeof value === "number") {
    return <Money fractionDigits={penceFor(value)} size="inherit" value={value} />;
  }
  if (kind === "percent" && typeof value === "number") {
    return <Num fractionDigits={placesFor(value)} kind="percent" size="inherit" value={value} />;
  }
  if (kind === "months" && typeof value === "number") {
    return <span className={figureClass}>{`${value} ${value === 1 ? "month" : "months"}`}</span>;
  }
  return <span className={figureClass}>{String(value)}</span>;
};

const Pieces: FC<{ pieces: ReadonlyArray<AskShownPiece>; figureClass: string }> = ({
  pieces,
  figureClass,
}) => (
  <>
    {pieces.map((piece, i) =>
      "slot" in piece ? (
        <Slot figureClass={figureClass} key={i} piece={piece} />
      ) : (
        <span key={i}>{piece.text}</span>
      ),
    )}
  </>
);

/**
 * The figure slots an answer used, once each, in the order they first appear, each as it was sent
 * (`value` is the sent one). A slot whose sent value is unknown (an older backend) is left out:
 * its exact value was never sent and must not be listed as if it was.
 */
function figureSlots(blocks: ReadonlyArray<AskShownBlock>): Array<SlotPiece> {
  const seen = new Map<string, SlotPiece>();
  const visit = (pieces: ReadonlyArray<AskShownPiece>) => {
    for (const piece of pieces) {
      if (
        "slot" in piece &&
        piece.kind !== "label" &&
        piece.sent !== null &&
        !seen.has(piece.slot)
      ) {
        seen.set(piece.slot, { ...piece, value: piece.sent });
      }
    }
  };
  for (const block of blocks) {
    if (block.kind === "list") {
      block.items.forEach(visit);
    } else {
      visit(block.pieces);
    }
  }
  return [...seen.values()];
}

export interface AskAnswerProps {
  blocks: ReadonlyArray<AskShownBlock>;
  /** Back to the page's questions. */
  onAskAnother: () => void;
}

/**
 * An answer to one preset question: Flump's blocks with its own figures filled in, the AI footer,
 * then what was sent (the rounded values the model was given) and a way back to the questions.
 */
export const AskAnswer: FC<AskAnswerProps> = ({ blocks, onAskAnother }) => {
  const classes = askAnswerRecipe();
  const sent = figureSlots(blocks);
  return (
    // Focus moves here when the answer replaces the questions, so it is read once, from the top.
    <div className={classes.root} data-testid="ask-answer" id="ask-answer" tabIndex={-1}>
      <div className={classes.blocks}>
        {blocks.map((block, i) => {
          if (block.kind === "heading") {
            return (
              <h4 className={classes.heading} key={i}>
                <Pieces figureClass={classes.figure} pieces={block.pieces} />
              </h4>
            );
          }
          if (block.kind === "list") {
            return (
              <ul className={classes.list} key={i}>
                {block.items.map((item, j) => (
                  <li key={j}>
                    <Pieces figureClass={classes.figure} pieces={item} />
                  </li>
                ))}
              </ul>
            );
          }
          return (
            <p className={classes.paragraph} key={i}>
              <Pieces figureClass={classes.figure} pieces={block.pieces} />
            </p>
          );
        })}
      </div>
      <p className={classes.footer}>{ASK_COPY.answerFooter}</p>
      {sent.length > 0 ? (
        <details className={classes.sent} data-testid="ask-sent" id="ask-sent">
          <summary className={classes.sentSummary}>{ASK_COPY.sentHeading}</summary>
          <dl className={classes.sentList}>
            {sent.map((piece) => (
              <div className={classes.sentRow} key={piece.slot}>
                <dt>{slotLabel(piece.slot)}</dt>
                <dd className={classes.sentValue}>
                  {/* The value the model was given (rounded), not the exact one shown above. */}
                  <Slot figureClass={classes.figure} piece={piece} />
                </dd>
              </div>
            ))}
          </dl>
        </details>
      ) : null}
      <div>
        <Button
          data-testid="ask-another"
          id="ask-another"
          onClick={onAskAnother}
          size="sm"
          type="button"
          variant="secondary"
        >
          {ASK_COPY.askAnother}
        </Button>
      </div>
    </div>
  );
};
