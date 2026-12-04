import {
  FIGURE_WORKING_TITLE,
  figureWorkingButtonLabel,
  formatFigureWorking,
} from "@flump/finance-engine/accounts";
import type {
  FigureWorking as FigureWorkingModel,
  FormattedFigureWorking,
} from "@flump/finance-engine/accounts";
import type { ReactNode } from "react";
import { InfoTip } from "../InfoTip";

export interface FigureWorkingProps {
  /** The engine's working for the figure on this line, built by the same call as the figure. */
  working: FigureWorkingModel;
  /** The figure's label, drawn beside the button; the panel opens full width under both. */
  children?: ReactNode;
  /** The label slot takes the row's width (a total row), as `InfoTip`'s `fill`. */
  fill?: boolean;
  testID?: string;
}

/**
 * The working, or null when its parts do not add up to its total. That is a builder bug: in a
 * development build (and the tests) it throws so it is caught there; a release build leaves the
 * working out, so the screen never shows a sum that does not add up (web's `FigureWorking`).
 */
export function formattedOrNull(
  working: FigureWorkingModel,
  dev: boolean = __DEV__,
): FormattedFigureWorking | null {
  try {
    return formatFigureWorking(working);
  } catch (error) {
    if (dev) {
      throw error;
    }
    return null;
  }
}

/**
 * An explained figure's button (W5, G15; web's `FigureWorking`): a small stamp "i" beside the
 * figure's label, named for its figure ("How left over each month is worked out"), that opens
 * "How this is worked out" in place with the real numbers. Opens on a tap, never on its own;
 * a screen reader hears "minus" and "equals" for the signs. Built on `InfoTip`, so it keeps the
 * 48 point target and announces the working when opened.
 */
export function FigureWorking({ working, children, fill, testID }: FigureWorkingProps) {
  const formatted = formattedOrNull(working);
  if (!formatted) {
    return children ?? null;
  }
  return (
    <InfoTip
      term={working.figureLabel}
      label={figureWorkingButtonLabel(working.figureLabel)}
      title={FIGURE_WORKING_TITLE}
      body={formatted.text}
      spokenBody={formatted.spoken}
      stamp
      fill={fill}
      testID={testID}
    >
      {children}
    </InfoTip>
  );
}
