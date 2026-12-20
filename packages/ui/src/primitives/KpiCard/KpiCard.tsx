import type { FigureWorking as FigureWorkingModel } from "@flump/finance-engine";
import type { IconComponent } from "@flump/icons/web";
import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import type { FC, ReactNode } from "react";
import { cx } from "../../../styled-system/css";
import { FigureWorking } from "../FigureWorking/FigureWorking";
import { Icon } from "../Icon/Icon";
import { InfoTip } from "../InfoTip/InfoTip";
import { Money } from "../Money/Money";
import type { MoneyProps } from "../Money/Money";
import { Skeleton } from "../Skeleton/Skeleton";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import type { StatusBadgeVariants } from "../StatusBadge/StatusBadge";
import { VisuallyHidden } from "../VisuallyHidden/VisuallyHidden";
import {
  kpiAction,
  kpiCardContainer,
  kpiDeltaContent,
  kpiDeltaRow,
  kpiCorner,
  kpiEyebrow,
  kpiFoot,
  kpiHeroValue,
  kpiLabel,
  kpiLoadingBar,
  kpiMoney,
  kpiNotSet,
  kpiNotSetAction,
  kpiSubtext,
  kpiValueBox,
  kpiValueRow,
} from "./KpiCard.styles";

/**
 * `globalThis.__FLUMP_OMIT_FIGURE_WORKINGS__` is replaced with `true` by the marketing site's Vite
 * `define`: it never shows a working, so its bundle leaves out the trigger and the engine's working
 * formatter. Undefined everywhere else. Read in this module, not imported, so the bundler drops the
 * working branch before it links chunks.
 */
const FIGURE_WORKINGS_SHOWN =
  (globalThis as typeof globalThis & { __FLUMP_OMIT_FIGURE_WORKINGS__?: boolean })
    .__FLUMP_OMIT_FIGURE_WORKINGS__ !== true;

export type KpiDeltaDirection = "up" | "down" | "flat";
/** `liability`: a falling balance is good news (positive tone), a rising one is danger. */
export type KpiDeltaPolarity = "asset" | "liability";

export interface KpiDelta {
  direction: KpiDeltaDirection;
  text: string;
  polarity?: KpiDeltaPolarity;
}

export type KpiCardTone = "default" | "hero";

export interface KpiCardProps {
  label: string;
  /**
   * @deprecated Use `HeroFigure` for the page's one headline figure (E16 P2). `KpiStrip` cards are
   * never the hero. Kept working so existing screens do not break.
   *
   * `hero` paints the card as the page's one headline block (`surface.hero`). Use it at most once
   * per page. Figures inside should use `tone="onHero"`. Falls back to the default
   * card while loading or when the value is unknown, so "Not set" keeps its muted contrast.
   * Action children (`action`, `emptyAction`) are not contrast-checked on the hero; avoid
   * interactive children until they are.
   */
  tone?: KpiCardTone;
  /**
   * A number renders through `Money` (en-GB, minus sign read as "minus", tabular-nums). `null`,
   * `undefined` or a non-finite number renders "Not set" (never a zero). Any other node is
   * rendered as given, as before.
   */
  value?: number | ReactNode;
  /** Formatting for a numeric `value` (ignored for other nodes). */
  valueFormat?: Pick<MoneyProps, "compact" | "currency" | "fractionDigits" | "signDisplay">;
  /** Legacy delta badge. Prefer `delta`, which adds an arrow so meaning never rests on colour. */
  deltaText?: string;
  deltaVariant?: StatusBadgeVariants["variant"];
  delta?: KpiDelta;
  /**
   * Optional one-line caption under the value. It contains no figure and does not restate the
   * value (E16 P1.5, P1.6). Leave it out when the label says enough.
   */
  subtext?: ReactNode;
  /** A small control beside the label (for example a menu). Not the "Not set" action. */
  action?: ReactNode;
  /**
   * How this figure is worked out (UX extra C): one or two plain sentences naming its inputs,
   * source and assumptions. Shown as an `InfoTip` beside the label, titled with the label. Use it
   * on computed figures only; a balance the user typed in needs none.
   */
  explain?: ReactNode;
  /** Engine-built working (W5 / G15). Takes precedence over free-text `explain`. */
  working?: FigureWorkingModel;
  /** Shows a skeleton in place of the value and marks the card busy. */
  loading?: boolean;
  /** Label used when `value` is null or undefined. */
  notSetLabel?: string;
  /**
   * The one action shown under "Not set", normally a single link such as "Add your rate"
   * (E16 P3.1).
   */
  emptyAction?: ReactNode;
  /**
   * Overrides unknown-value detection for `KpiStrip`'s empty prompt (E16 P3.2). By default a card
   * is unset when `value` is null, undefined or a non-finite number and it is not loading.
   */
  unset?: boolean;
  id?: string;
  className?: string;
}

/** True when the text holds any digit 0 to 9 (a figure, not a word value). */
const hasDigit = (text: string): boolean => [...text].some((c) => c >= "0" && c <= "9");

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

/** True when a card with these props shows "Not set" (used by `KpiStrip`, E16 P3.2). */
export const isKpiCardUnset = (
  props: Pick<KpiCardProps, "value" | "loading" | "unset">,
): boolean => {
  if (props.unset !== undefined) {
    return props.unset;
  }
  if (props.loading) {
    return false;
  }
  const { value } = props;
  return (
    value === null || value === undefined || (typeof value === "number" && !Number.isFinite(value))
  );
};

export const deltaTone = (
  direction: KpiDeltaDirection,
  polarity: KpiDeltaPolarity = "asset",
): NonNullable<StatusBadgeVariants["variant"]> => {
  if (direction === "flat") {
    return "neutral";
  }
  const good = polarity === "liability" ? direction === "down" : direction === "up";
  return good ? "positive" : "danger";
};

const renderValue = (
  value: ReactNode,
  valueFormat: KpiCardProps["valueFormat"],
  cardTone: KpiCardTone,
) => (
  // One wrapper and one text style for every kind of value, so a strip never mixes sizes (R2-2).
  // The outer box is the size container the value's steps read (see kpiValueBox).
  <div className={kpiValueBox()} data-kpi-value-box="">
    <div
      className={kpiHeroValue({
        tone: cardTone,
        word: typeof value === "string" && !hasDigit(value),
      })}
      data-kpi-value=""
    >
      {typeof value === "number" ? (
        <Money
          {...valueFormat}
          className={kpiMoney()}
          size="kpi"
          tone={cardTone === "hero" ? "onHero" : "default"}
          value={value}
        />
      ) : (
        value
      )}
    </div>
  </div>
);

export const KpiCard: FC<KpiCardProps> = ({
  label,
  value,
  valueFormat,
  deltaText,
  deltaVariant = "neutral",
  delta,
  subtext,
  action,
  explain,
  working,
  loading = false,
  notSetLabel = "Not set",
  emptyAction,
  tone = "default",
  unset,
  id,
  className,
}) => {
  // `unset` wins when given (as `isKpiCardUnset` reads it), so a £0 can read "None".
  const isEmpty =
    unset ??
    (value === null ||
      value === undefined ||
      (typeof value === "number" && !Number.isFinite(value)));
  const cardTone = tone === "hero" && !isEmpty && !loading ? "hero" : "default";
  const showEmptyAction = !loading && isEmpty && Boolean(emptyAction);
  const showDelta = !loading && Boolean(delta || deltaText);
  const hasFoot = showEmptyAction || showDelta || Boolean(subtext);
  const info =
    FIGURE_WORKINGS_SHOWN && !isEmpty && !loading && working ? (
      <FigureWorking id={id ? `${id}-working` : undefined} working={working} />
    ) : explain ? (
      <InfoTip term={label}>{explain}</InfoTip>
    ) : null;

  return (
    <div
      aria-busy={loading || undefined}
      className={cx(kpiCardContainer({ tone: cardTone }), className)}
      data-grain="figure"
      data-kpi-card=""
      data-testid={id}
      data-tone={cardTone === "hero" ? "hero" : undefined}
      data-unset={isKpiCardUnset({ value, loading, unset }) || undefined}
      id={id}
    >
      {/* The label on the left; the action badge and the info button in the card's top right
          corner, the info button last (Marc, 20 Dec 2026, H7). */}
      <div className={kpiEyebrow()} data-kpi-eyebrow="">
        <span className={kpiLabel({ tone: cardTone })} data-kpi-label="">
          <span>{label}</span>
        </span>
        {action || info ? (
          <div className={kpiCorner({ tone: cardTone })} data-kpi-corner="">
            {action ? <div className={kpiAction()}>{action}</div> : null}
            {info}
          </div>
        ) : null}
      </div>

      <div className={kpiValueRow()}>
        {loading ? (
          <div className={kpiLoadingBar()}>
            <Skeleton label="Loading" />
          </div>
        ) : isEmpty ? (
          // E16 P3.1: body size, regular weight, muted, so it never outranks a real value.
          <span className={kpiNotSet()} data-unknown="true">
            {notSetLabel}
          </span>
        ) : (
          renderValue(value, valueFormat, cardTone)
        )}
      </div>

      {hasFoot ? (
        // Everything under the value in one slot, so a KpiStrip can line the values up across a
        // row (the strip gives each card three shared rows: label, value, foot).
        <div className={kpiFoot()} data-kpi-foot="">
          {showEmptyAction ? <div className={kpiNotSetAction()}>{emptyAction}</div> : null}

          {/* The badge has its own row, so the value sits on the same baseline with or without it. */}
          {showDelta ? (
            <div className={kpiDeltaRow()}>
              {delta ? (
                <StatusBadge size="sm" variant={deltaTone(delta.direction, delta.polarity)}>
                  <span className={kpiDeltaContent()}>
                    <Icon icon={DELTA_ICON[delta.direction]} size="sm" />
                    <VisuallyHidden>{DELTA_SPOKEN[delta.direction]}</VisuallyHidden>
                    <span>{delta.text}</span>
                  </span>
                </StatusBadge>
              ) : (
                <StatusBadge size="sm" variant={deltaVariant}>
                  {deltaText}
                </StatusBadge>
              )}
            </div>
          ) : null}

          {subtext && (
            <div className={kpiSubtext({ tone: cardTone })} data-kpi-subtext="">
              {subtext}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
};

export default KpiCard;
