import {
  FIGURE_WORKING_TITLE,
  FigureWorkingMismatchError,
  type FigureWorking as FigureWorkingModel,
  figureWorkingButtonLabel,
  figureWorkingMismatch,
  formatFigureWorking,
} from "@flump/finance-engine";
import { Info } from "lucide-react";
import type { FC } from "react";
import { cx } from "../../../styled-system/css";
import { IconButton } from "../Button";
import { Icon } from "../Icon";
import { Popover, type PopoverProps } from "../Popover";
import { VisuallyHidden } from "../VisuallyHidden";
import { figureWorkingBodyRecipe, figureWorkingTriggerRecipe } from "./FigureWorking.styles";

declare const process: { env: { NODE_ENV?: string } };

export interface FigureWorkingProps {
  /** Engine-built working explaining how the figure on this line is calculated. */
  working: FigureWorkingModel;
  side?: PopoverProps["side"];
  align?: PopoverProps["align"];
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Id for the popover body (also data-testid). */
  id?: string;
  className?: string;
}

/**
 * Formats and renders the working sentence only once the popover is mounted/open, keeping initial
 * closed page renders free of formatting work.
 */
const FigureWorkingBody: FC<{ working: FigureWorkingModel }> = ({ working }) => {
  const formatted = formatFigureWorking(working);
  return (
    <p className={figureWorkingBodyRecipe()} data-figure-working-body="">
      {formatted.tokens.map((token, index) =>
        token.kind === "text" ? (
          <span key={`${index}-${token.kind}`}>{token.value}</span>
        ) : (
          <span key={`${index}-${token.kind}`}>
            <span aria-hidden="true">{token.visual}</span>
            <VisuallyHidden> {token.spoken} </VisuallyHidden>
          </span>
        ),
      )}
    </p>
  );
};

/**
 * Small stamp "i" trigger beside a figure's label. Opens "How this is worked out" on click, tap,
 * Enter or Space (never hover alone), with spoken "minus", "equals" and "times" for assistive tech.
 *
 * A sum working whose parts do not add up to its total is a builder bug: it throws in tests and
 * development so it is caught there, and in production the working is left out (no trigger) so
 * the page never crashes and nothing that does not add up is shown.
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
}) => {
  const mismatch = figureWorkingMismatch(working);
  if (mismatch) {
    if (process.env.NODE_ENV !== "production") throw new FigureWorkingMismatchError(mismatch);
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
          size="sm"
          variant="ghost"
        >
          <Icon icon={Info} size="sm" stamp="small" />
        </IconButton>
      }
    >
      <FigureWorkingBody working={working} />
    </Popover>
  );
};

export default FigureWorking;
