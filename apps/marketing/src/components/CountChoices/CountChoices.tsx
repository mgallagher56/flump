import type { FC } from "react";
import { chartTone } from "../../utils/chartTone";
import type { ChartTone } from "../../utils/chartTone";
import {
  always,
  counted,
  hidden,
  knob,
  rows,
  toggle,
  track,
  trackFill,
  words,
} from "./CountChoices.styles";

export interface CountChoice {
  /** Unique in the list. */
  name: string;
  amount: number;
  tone: ChartTone;
  /** On or off as the person set it, or "always" for what has no switch. */
  counts: boolean | "always";
}

export interface CountChoicesProps {
  /** Names the list for a screen reader. */
  label: string;
  choices: ReadonlyArray<CountChoice>;
}

const WORDS = { true: "Counted", false: "Not counted", always: "Always counted" } as const;

/**
 * What a total counts: each thing with a drawing of its switch and, while it counts, a bar on one
 * scale. A picture of the app's choices, never a control: a screen reader hears each in words.
 */
export const CountChoices: FC<CountChoicesProps> = ({ label, choices }) => {
  const top = Math.max(1, ...choices.map(({ amount }) => amount));
  return (
    <ul aria-label={label} className={rows}>
      {choices.map(({ name, amount, tone, counts }) => (
        <li key={name}>
          <div className={words}>
            <span>{name}</span>{" "}
            <span className={counts === "always" ? always : hidden}>{WORDS[`${counts}`]}</span>
            {counts !== "always" && (
              <span aria-hidden="true" className={toggle({ on: counts })}>
                <span className={knob({ on: counts })} />
              </span>
            )}
          </div>
          <svg aria-hidden="true" className={`${track} ${chartTone({ tone })}`} focusable="false">
            <rect className={trackFill} height="100%" rx="5" width="100%" />
            {counts !== false && (
              <rect
                className={counted}
                data-counted={name}
                height="100%"
                rx="5"
                width={`${Math.round((amount / top) * 100)}%`}
              />
            )}
          </svg>
        </li>
      ))}
    </ul>
  );
};
