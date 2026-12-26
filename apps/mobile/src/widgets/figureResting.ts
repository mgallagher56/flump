import { scheme } from "../../../../packages/product/dist/phone";
import { dark, fontSizes, light } from "../../../../packages/tokens/dist/native.generated";
import type { NativeTheme } from "../../../../packages/tokens/dist/native.generated";
import { FIGURE_WIDGETS_COPY, WIDGET_STATES_COPY } from "../copy/homeWidgets";
import type { QuickAddAction } from "./quickAddResting";

/**
 * The four widgets that can show figures, before the app has said anything. As `quickAddResting.ts`,
 * the phone's build draws them from this file by itself, so it holds only types, literals and
 * relative imports, and never anything of a person's.
 */

/** The widgets' names in app.config.ts and in the phone's own records: never change them once out. */
export const FIGURE_WIDGETS = {
  oneFigure: "FlumpOneFigure",
  workTimer: "FlumpWorkTimer",
  savingsGoal: "FlumpSavingsGoal",
  overview: "FlumpOverview",
} as const;
export type FigureWidget = keyof typeof FIGURE_WIDGETS;

interface FigureColours {
  readonly card: string;
  readonly ink: string;
  readonly muted: string;
  readonly figure: string;
  readonly track: string;
  readonly mark: string;
  readonly button: string;
  readonly onButton: string;
  readonly tile: string;
}

/** The words one figure widget draws. The four share one layout, so an empty part is left out. */
export interface FigureView {
  readonly title: string;
  readonly value: string;
  /** True for a figure, time or name of the person's: iPhone blanks it while the phone is locked. */
  readonly personal: boolean;
  /** "of £5,000", or "". */
  readonly target: string;
  /** 0 to 100; -1 draws no bar. */
  readonly percent: number;
  readonly rows: ReadonlyArray<{ readonly label: string; readonly value: string }>;
  /** The timer's button words, or "". A press anywhere on the widget does the same. */
  readonly button: string;
  readonly actions: ReadonlyArray<QuickAddAction>;
  readonly foot: string;
  readonly openUrl: string;
}

export interface FigureWidgetProps extends FigureView {
  /** As Quick add's. */
  readonly textScale: number;
  /** Android's letter sizes, from the app's own scale. */
  readonly sizes: Pick<typeof fontSizes, "xs" | "sm" | "md" | "xl" | "3xl">;
  readonly light: FigureColours;
  readonly dark: FigureColours;
}

const cardColours = ({ colors }: NativeTheme): FigureColours => ({
  card: colors["surface.card"],
  ink: colors["text.primary"],
  muted: colors["text.muted"],
  figure: colors["text.heroFigure"],
  track: colors["surface.tint.teal"],
  mark: colors.primary,
  button: colors["primary.solid"],
  onButton: colors["primary.foreground"],
  tile: colors["primary.subtle"],
});

/** One figure stands on the hero's colour, as the top figure on Home does. */
const heroColours = (theme: NativeTheme): FigureColours => ({
  ...cardColours(theme),
  card: theme.colors["surface.hero"],
  ink: theme.colors["text.onHero"],
  muted: theme.colors["text.onHero"],
});

/** The part of a view most widgets leave empty. */
export const EMPTY_VIEW = {
  personal: false,
  target: "",
  percent: -1,
  rows: [],
  button: "",
  actions: [],
} as const;

export const WIDGET_SETTINGS_URL = `${scheme}://settings/widgets`;

const colours = { light: cardColours(light), dark: cardColours(dark) };
const resting = (title: string) => ({
  ...EMPTY_VIEW,
  title,
  value: WIDGET_STATES_COPY.off,
  foot: WIDGET_STATES_COPY.offFoot,
  openUrl: WIDGET_SETTINGS_URL,
  textScale: 1,
  sizes: {
    xs: fontSizes.xs,
    sm: fontSizes.sm,
    md: fontSizes.md,
    xl: fontSizes.xl,
    "3xl": fontSizes["3xl"],
  },
  ...colours,
});

export const FIGURES_RESTING: Readonly<Record<FigureWidget, FigureWidgetProps>> = {
  oneFigure: {
    ...resting(FIGURE_WIDGETS_COPY.oneFigure.title),
    light: heroColours(light),
    dark: heroColours(dark),
  },
  workTimer: resting(FIGURE_WIDGETS_COPY.workTimer.title),
  savingsGoal: resting(FIGURE_WIDGETS_COPY.savingsGoal.title),
  overview: resting(FIGURE_WIDGETS_COPY.overview.title),
};
