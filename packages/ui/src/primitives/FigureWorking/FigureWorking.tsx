import {
  FIGURE_WORKING_TITLE,
  FigureWorkingMismatchError,
  figureWorkingButtonLabel,
  figureWorkingGapSize,
  figureWorkingMismatch,
  formatFigureWorking,
  tokenizeWorkingText,
} from "@flump/finance-engine";
import type {
  FigureWorkingOperator,
  FormattedFigureWorkingRow,
  FigureWorkingGapSize,
  FigureWorking as FigureWorkingModel,
} from "@flump/finance-engine";
import { Info } from "@flump/icons/web";
import { useEffect } from "react";
import type { FC, ReactNode } from "react";
import { cx } from "../../../styled-system/css";
import { IconButton } from "../Button/Button";
import { useFigureWorkingGroupItem } from "../FigureWorkingGroup/FigureWorkingGroup";
import { Icon } from "../Icon/Icon";
import { Popover } from "../Popover/Popover";
import type { PopoverProps } from "../Popover/Popover";
import { VisuallyHidden } from "../VisuallyHidden/VisuallyHidden";
import {
  figureWorkingAmountRecipe,
  figureWorkingBodyRecipe,
  figureWorkingLabelRecipe,
  figureWorkingNoteRecipe,
  figureWorkingOpRecipe,
  figureWorkingRowRecipe,
  figureWorkingRowsRecipe,
  figureWorkingSentenceRecipe,
  figureWorkingTriggerRecipe,
} from "./FigureWorking.styles";

declare const process: { env: { NODE_ENV?: string } };

/**
 * A working's id, named for its figure and ending in "-working" ("budget-left-over-working",
 * `${kpiId}-working`). Many are built from a card's id, so there is no fixed list: the type holds
 * the naming rule the e2e pairing (explained-figures.spec.ts) relies on.
 */
export type FigureWorkingId = `${string}-working`;

/** The id reported for a working rendered without one. */
const UNNAMED_FIGURE_WORKING_ID = "unnamed";

/**
 * What is reported when production hides a working that does not add up: the working's id and
 * the size of the gap only. Never an amount, a label or anything the person typed.
 */
export interface FigureWorkingHiddenReport {
  workingId: FigureWorkingId | typeof UNNAMED_FIGURE_WORKING_ID;
  gap: FigureWorkingGapSize;
}

let hiddenReporter: ((report: FigureWorkingHiddenReport) => void) | null = null;

/**
 * Sets where hidden workings are reported (the app's error reporting), or null for nowhere. The
 * app sets it once its error reporting has started; until then nothing is reported.
 */
export function setFigureWorkingHiddenReporter(
  reporter: ((report: FigureWorkingHiddenReport) => void) | null,
): void {
  hiddenReporter = reporter;
}

export interface FigureWorkingProps {
  /** Engine-built working explaining how the figure on this line is calculated. */
  working: FigureWorkingModel;
  side?: PopoverProps["side"];
  align?: PopoverProps["align"];
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Id for the popover body (also data-testid); `${id}-trigger` names its button. */
  id?: FigureWorkingId;
  className?: string;
  /**
   * One line after the notes, for a link to where the figure's inputs are kept ("View your savings
   * accounts" under Breathing room). Never a second working.
   */
  footer?: ReactNode;
}

/** A sign, shown as itself and spoken as a word ("minus", "divided by"). */
const Operator: FC<{ op: FigureWorkingOperator | null }> = ({ op }) => (
  <span className={figureWorkingOpRecipe()}>
    {op ? (
      <>
        <span aria-hidden="true">{op.visual}</span>
        <VisuallyHidden>{op.spoken} </VisuallyHidden>
      </>
    ) : null}
  </span>
);

/** Text with each sign shown as itself and spoken as a word, so "−£80" is heard as "minus £80". */
const SpokenSigns: FC<{ text: string }> = ({ text }) => (
  <>
    {tokenizeWorkingText(text).map((token, index) =>
      token.kind === "text" ? (
        <span key={`${index}-${token.kind}`}>{token.value}</span>
      ) : (
        <span key={`${index}-${token.kind}`}>
          <span aria-hidden="true">{token.visual}</span>
          <VisuallyHidden> {token.spoken} </VisuallyHidden>
        </span>
      ),
    )}
  </>
);

const WorkingRow: FC<{ row: FormattedFigureWorkingRow; result?: boolean }> = ({ row, result }) => (
  <li
    className={figureWorkingRowRecipe({ result })}
    data-figure-working-row={result ? "result" : ""}
  >
    <Operator op={row.op} />
    <span className={figureWorkingLabelRecipe({ result })}>{row.label} </span>
    <span className={figureWorkingAmountRecipe({ result })}>
      <SpokenSigns text={row.amount} />
    </span>
  </li>
);

/**
 * Formats and renders the working only once the popover is mounted/open, keeping initial closed
 * page renders free of formatting work. A working with lines shows one line per amount and the
 * answer on its own line; one without shows its sentence. Notes follow, one short line each.
 */
const FigureWorkingBody: FC<{ working: FigureWorkingModel; footer?: ReactNode }> = ({
  working,
  footer,
}) => {
  const formatted = formatFigureWorking(working);
  return (
    <div className={figureWorkingBodyRecipe()} data-figure-working-body="">
      {formatted.rows && formatted.result ? (
        <ul className={figureWorkingRowsRecipe()}>
          {formatted.rows.map((row, index) => (
            <WorkingRow key={`${index}-${row.label}`} row={row} />
          ))}
          <WorkingRow result row={formatted.result} />
        </ul>
      ) : (
        <p className={figureWorkingSentenceRecipe()}>
          <SpokenSigns text={formatted.sentence} />
        </p>
      )}
      {formatted.notes.map((note) => (
        <p className={figureWorkingNoteRecipe()} key={note}>
          {note}
        </p>
      ))}
      {footer ? <p className={figureWorkingNoteRecipe()}>{footer}</p> : null}
    </div>
  );
};

/**
 * Small stamp "i" trigger beside a figure's label. Opens "How this is worked out" on click, tap,
 * Enter or Space (never hover alone), with spoken "minus", "equals" and "times" for assistive tech.
 *
 * A sum working whose parts do not add up to its total is a builder bug: it throws in tests and
 * development so it is caught there, and in production the working is left out (no trigger) so
 * the page never crashes and nothing that does not add up is shown. Production reports the hidden
 * working (its id and gap size, no figures) to `setFigureWorkingHiddenReporter`'s reporter.
 */
export const FigureWorking: FC<FigureWorkingProps> = ({
  working,
  side = "bottom",
  align = "start",
  open,
  defaultOpen,
  onOpenChange,
  id,
  className,
  footer,
}) => {
  const mismatch = figureWorkingMismatch(working);
  const hiddenGap =
    mismatch && process.env.NODE_ENV === "production" ? figureWorkingGapSize(working) : null;
  const workingId = id ?? UNNAMED_FIGURE_WORKING_ID;
  // Reported after render, once per hidden working, so a re-render does not report it again.
  useEffect(() => {
    if (hiddenGap) {
      hiddenReporter?.({ workingId, gap: hiddenGap });
    }
  }, [hiddenGap, workingId]);
  // Inside a FigureWorkingGroup the triggers share one Tab stop and the arrow keys move between them.
  const grouped = useFigureWorkingGroupItem();
  if (mismatch) {
    if (process.env.NODE_ENV !== "production") {
      throw new FigureWorkingMismatchError(mismatch);
    }
    return null;
  }
  return (
    <Popover
      align={align}
      defaultOpen={defaultOpen}
      id={id}
      onOpenChange={onOpenChange}
      open={open}
      showClose={false}
      side={side}
      size="md"
      title={FIGURE_WORKING_TITLE}
      trigger={
        <IconButton
          className={cx(figureWorkingTriggerRecipe(), className)}
          data-figure-working-trigger=""
          data-testid={id ? `${id}-trigger` : undefined}
          data-working-id={id}
          id={id ? `${id}-trigger` : undefined}
          label={figureWorkingButtonLabel(working.figureLabel)}
          {...grouped}
          size="sm"
          variant="ghost"
        >
          <Icon icon={Info} size="sm" stamp="small" />
        </IconButton>
      }
    >
      <FigureWorkingBody footer={footer} working={working} />
    </Popover>
  );
};

export default FigureWorking;
