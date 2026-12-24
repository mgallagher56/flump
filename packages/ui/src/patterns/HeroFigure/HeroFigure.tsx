import type { FigureWorking as FigureWorkingModel } from "@flump/finance-engine";
import { Info } from "@flump/icons/web";
import type { IconComponent } from "@flump/icons/web";
import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { isValidElement, useId } from "react";
import type { FC, ReactNode } from "react";
import { cx } from "../../../styled-system/css";
import { useSavedFigureChange } from "../../hooks/useSavedFigureChange";
import { IconButton } from "../../primitives/Button/Button";
import { FigureWorking } from "../../primitives/FigureWorking/FigureWorking";
import type { FigureWorkingId } from "../../primitives/FigureWorking/FigureWorking";
import { Icon } from "../../primitives/Icon/Icon";
import { InfoTip } from "../../primitives/InfoTip/InfoTip";
import { infoTipTriggerRecipe } from "../../primitives/InfoTip/InfoTip.styles";
import type { KpiDelta, KpiDeltaDirection } from "../../primitives/KpiCard/KpiCard";
import { formatMoney } from "../../primitives/Money/Money";
import type { MoneyProps } from "../../primitives/Money/Money";
import { VisuallyHidden } from "../../primitives/VisuallyHidden/VisuallyHidden";
import { heroFigure } from "./HeroFigure.styles";

/**
 * `globalThis.__FLUMP_OMIT_FIGURE_WORKINGS__` is replaced with `true` by the marketing site's Vite
 * `define`: it never shows a working, so its bundle leaves out the trigger and the engine's working
 * formatter. Undefined everywhere else. Read in this module, not imported, so the bundler drops the
 * working branch before it links chunks.
 */
const FIGURE_WORKINGS_SHOWN =
  (globalThis as typeof globalThis & { __FLUMP_OMIT_FIGURE_WORKINGS__?: boolean })
    .__FLUMP_OMIT_FIGURE_WORKINGS__ !== true;

const DELTA_ICON: Record<KpiDeltaDirection, IconComponent> = {
  up: ArrowUp,
  down: ArrowDown,
  flat: Minus,
};

const DELTA_SPOKEN: Record<KpiDeltaDirection, string> = {
  up: "Up",
  down: "Down",
  flat: "No change",
};

interface HeroFigureBaseProps {
  /** What the figure is, in sentence case ("Net worth"). */
  label: string;
  /**
   * The headline value. A number renders as whole pounds (en-GB, tabular, minus read as "minus").
   * `null`, `undefined`, a non-finite number or an empty string is unknown: the hero is not
   * drawn and a plain block with "Not set" and the prompt shows instead (E16 P2.3, P3).
   */
  value?: number | ReactNode;
  /**
   * Wraps the drawn value, for a page that follows the figure itself from one page to the next (the
   * web app's `SharedFigure`). It must draw what it is given.
   */
  frameValue?: (value: ReactNode) => ReactNode;
  /**
   * How this figure is worked out (UX extra C): one or two plain sentences naming its inputs,
   * source and assumptions. Shown as an `InfoTip` beside the label, titled with the label.
   */
  explain?: ReactNode;
  /**
   * The info button opens the figure's full workings elsewhere (a dialog the page owns) in place
   * of `explain`'s popover: the Self Assessment bill opens "How the estimate is worked out"
   * (Marc, 20 Dec 2026). `label` is the button's name, the title of what it opens.
   */
  explainOpens?: { label: string; onOpen: () => void };
  /** Engine-built working (W5 / G15). Takes precedence over free-text `explain`. */
  working?: FigureWorkingModel;
  /**
   * Id for the working's popover body (and `-trigger` for its button), named for the figure
   * ("savings-total-working"). Defaults to `{id}-working`.
   */
  workingId?: FigureWorkingId;
  /**
   * Marks the value as an estimate, inside the hero ("Unverified estimate"). Only for a page whose
   * answer is an estimate (take-home pay, an estimated tax bill, a calculator's result). Saved
   * figures such as net worth and balances never carry it. Not drawn when the value is unknown.
   */
  estimateLabel?: string;
  /**
   * One small drawing beside the figure (the Home net worth trend bars), at the end of the block
   * on a wide card and under the figure on a narrow one, never squeezed. It carries its own text
   * alternative. Not drawn when the value is unknown.
   */
  aside?: ReactNode;
  /**
   * Small icon buttons for the card's top right corner, before the info button (Home's net worth
   * edit button). Every corner control sits above a whole-card link, so it works on its own.
   */
  cornerActions?: ReactNode;
  /**
   * A link that opens the figure's own page, laid over the whole card (Home's net worth opens its
   * history). Pass a router link or an anchor with an accessible name; this package never imports
   * a router. The corner controls and the aside stay above it and work on their own, and the card
   * draws the link's focus ring. Not drawn when the value is unknown.
   */
  cardLink?: ReactNode;
  /**
   * The value is a figure the reader saves (a balance, a total of them), not a calculator's answer.
   * When a save changes it, the new figure fades in and a pale wash passes behind it once
   * (`useSavedFigureChange`). Never on arrival.
   */
  saved?: boolean;
  /** Names the figure across the app, as `data-figure` ("netWorth"), for the checks that compare it. */
  figureKey?: string;
  /**
   * The figure's change, smaller and beside it, or under it in a card too narrow for both. For a page
   * about how the figure moves (Net worth history), where `subline` says between which months.
   */
  changeBeside?: KpiDelta;
  /** How `changeBeside` is worked out: its own button, straight after it. */
  changeWorking?: FigureWorkingModel;
  /** Without its "-working", the change's own element id. Defaults to `<id>-change-working`. */
  changeWorkingId?: FigureWorkingId;
  /** Formatting for a numeric `value`. */
  valueFormat?: Pick<MoneyProps, "compact" | "currency" | "fractionDigits" | "signDisplay">;
  /** Replaces "Not set" when the value is unknown. */
  notSetLabel?: string;
  /** One sentence naming what to add, shown when the value is unknown. */
  emptyPrompt?: ReactNode;
  /** One action (a link or button) shown when the value is unknown. */
  emptyAction?: ReactNode;
  /**
   * Element id, also used as `data-testid` (component guidelines: tested elements pair the two).
   * Defaults to "hero-figure"; a page has one hero figure (P2.2), so the default is unique.
   */
  id?: string;
  className?: string;
}

/** One delta or one sub-line, never both (E16 P1.5, P6). */
export type HeroFigureProps = HeroFigureBaseProps &
  (
    | {
        /** One change figure under the value, drawn as an arrow plus text in the hero ink. */
        delta?: KpiDelta;
        subline?: never;
      }
    | {
        delta?: never;
        /** One short line under the value, with at most one figure. */
        subline?: ReactNode;
      }
  );

const isUnknown = (value: HeroFigureBaseProps["value"]) =>
  value === null ||
  value === undefined ||
  value === "" ||
  (typeof value === "number" && !Number.isFinite(value));

const renderValue = (
  value: number | ReactNode,
  valueFormat: HeroFigureBaseProps["valueFormat"],
): ReactNode => {
  if (typeof value !== "number") {
    return value;
  }
  const formatted = formatMoney(value, valueFormat);
  return formatted.spoken ? (
    <>
      <span aria-hidden="true">{formatted.text}</span>
      <VisuallyHidden>{formatted.spoken}</VisuallyHidden>
    </>
  ) : (
    formatted.text
  );
};

const deltaWords = ({ direction, text }: KpiDelta): ReactNode => (
  <>
    <Icon icon={DELTA_ICON[direction]} size="sm" />
    <VisuallyHidden>{DELTA_SPOKEN[direction]}</VisuallyHidden>
    <span>{text}</span>
  </>
);

const asIs = (value: ReactNode): ReactNode => value;

/**
 * The page's one headline figure (E16 P2), placed directly under `PageHeader`. Draws the single
 * `surface.hero` block on the page (`data-tone="hero"`), with no decoration (E16 round 4: the disc crossed the sub-line on a phone). It never
 * holds a scenario outcome. It holds an estimate only on a page whose answer is one (owner ruling
 * 2026-11-15), and then `estimateLabel` names it inside the hero. When the value is unknown it falls back to a plain card
 * with "Not set" and one setup prompt, and the hero is not drawn.
 */
export const HeroFigure: FC<HeroFigureProps> = ({
  label,
  value,
  valueFormat,
  frameValue = asIs,
  saved = false,
  figureKey,
  explain,
  explainOpens,
  working,
  workingId,
  estimateLabel,
  delta,
  subline,
  aside,
  cornerActions,
  cardLink,
  changeBeside,
  changeWorking,
  notSetLabel = "Not set",
  emptyPrompt,
  emptyAction,
  id = "hero-figure",
  changeWorkingId = `${id}-change-working`,
  className,
}) => {
  const labelId = useId();
  const changeId = changeWorkingId.replace(/-working$/, "");
  // An element is a new object on every render, so only plain values can say that they changed.
  const tracked = saved && !isValidElement(value);
  const change = useSavedFigureChange(tracked ? value : undefined);
  const shownValue = tracked ? change.displayedValue : value;
  const unknown = isUnknown(shownValue);
  const slots = heroFigure({ tone: unknown ? "plain" : "hero" });

  if (unknown) {
    return (
      <div
        aria-labelledby={labelId}
        className={cx(slots.root, className)}
        data-grain="standard"
        data-hero-figure=""
        data-testid={id}
        id={id}
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a labelled group of text, not a form fieldset.
        role="group"
      >
        <div className={slots.content}>
          <p className={slots.label} id={labelId}>
            {label}
          </p>
          <p className={slots.unset} data-unknown="true">
            {notSetLabel}
          </p>
          {emptyPrompt ? <p className={slots.prompt}>{emptyPrompt}</p> : null}
          {emptyAction ? <div className={slots.action}>{emptyAction}</div> : null}
        </div>
      </div>
    );
  }

  const info =
    FIGURE_WORKINGS_SHOWN && working ? (
      <FigureWorking id={workingId ?? `${id}-working`} working={working} />
    ) : explainOpens ? (
      <IconButton
        aria-haspopup="dialog"
        className={infoTipTriggerRecipe()}
        data-testid={`${id}-explain`}
        label={explainOpens.label}
        size="sm"
        variant="ghost"
        onClick={explainOpens.onOpen}
      >
        <Icon icon={Info} size="sm" stamp="small" />
      </IconButton>
    ) : explain ? (
      <InfoTip term={label}>{explain}</InfoTip>
    ) : null;
  // The label on the left and the card's own controls in its top right corner, the info button
  // last, across the whole card even beside an aside (Marc, 20 Dec 2026, H7).
  const labelRow = (
    <div className={slots.labelRow}>
      <p className={slots.label} id={labelId}>
        {label}
      </p>
      {info || cornerActions ? (
        <div className={slots.corner} data-hero-corner="">
          {cornerActions}
          {info ? (
            <span className={slots.info} data-hero-info="">
              {info}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );

  const figure = isValidElement(shownValue) ? (
    <div className={slots.value} data-hero-figure-value="">
      {frameValue(shownValue)}
    </div>
  ) : (
    <p
      className={slots.value}
      data-figure={figureKey}
      data-hero-figure-value=""
      data-out={change.isOut ? "" : undefined}
    >
      {frameValue(renderValue(shownValue, valueFormat))}
    </p>
  );
  const content = (
    <div className={slots.content}>
      {estimateLabel ? (
        <p className={slots.estimate} data-estimate-label="true">
          {estimateLabel}
        </p>
      ) : null}
      {changeBeside ? (
        <div className={slots.figureRow}>
          {figure}
          <div className={slots.changeGroup}>
            <p className={slots.changeBeside} data-testid={changeId} id={changeId}>
              {deltaWords(changeBeside)}
            </p>
            {FIGURE_WORKINGS_SHOWN && changeWorking ? (
              <span className={slots.info} data-hero-info="">
                <FigureWorking id={changeWorkingId} working={changeWorking} />
              </span>
            ) : null}
          </div>
        </div>
      ) : (
        figure
      )}
      {delta ? (
        <p className={slots.delta}>{deltaWords(delta)}</p>
      ) : subline ? (
        <p className={slots.subline}>{subline}</p>
      ) : null}
    </div>
  );

  return (
    <div
      aria-labelledby={labelId}
      className={cx(slots.root, className)}
      data-grain="figure"
      data-hero-figure=""
      data-testid={id}
      data-tone="hero"
      data-wash={change.isWashed ? "" : undefined}
      id={id}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a labelled group of text, not a form fieldset.
      role="group"
    >
      {labelRow}
      {cardLink ? (
        <span className={slots.cardLink} data-hero-card-link="">
          {cardLink}
        </span>
      ) : null}
      {aside ? (
        <div className={slots.body}>
          {content}
          <div className={slots.aside}>{aside}</div>
        </div>
      ) : (
        content
      )}
    </div>
  );
};

export default HeroFigure;
