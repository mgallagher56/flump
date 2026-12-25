import { useContext, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode, Ref } from "react";
import type { TextStyle } from "react-native";
import { LaidOutContext } from "../../theme/laidOut";
import type { TextRef } from "./Text";
import { breaksInsideWord, sidePadding, WHOLE_WORDS_STEP, wordLines } from "./Text.styles";

/** A measured word's width is rounded to the pixel, so the text aims a hair under the room it has. */
const ROOM = 0.99;
/** Rounding alone can put a word that fits this many points over its box. */
const ROUNDING = 0.5;

interface WholeWordsOptions {
  /** False for a text that may break inside a word, or has a line limit. */
  on: boolean;
  /** The least the text may shrink to (`wholeWordsFloor`). */
  floor: number;
  /**
   * The text size in force. At the default size and under, a word almost always has room, so nothing
   * is measured and `onLines` answers the rare one that has not.
   */
  textScale: number;
  children: ReactNode;
  /** The style the text is drawn with, before it steps down. */
  base: TextStyle;
  fontScale: number;
  ref: Ref<TextRef | null> | undefined;
}

/**
 * How much smaller a text is drawn so that no word breaks in two, found before it is first drawn.
 *
 * `onTextLayout` reports a broken word only once it is on the screen, so stepping down from there
 * showed the full size for a frame ("Wher / e to get help", iPhone's largest text, 25 Dec 2026).
 * React Native hands a render to the screen once its layout effects, and the renders they ask for,
 * are done. So while `probe` is set the text is rendered with its words one to a line beside it, both
 * are measured, and the size is settled first. `onLines` stays for what changes later, such as a
 * narrower column. (iOS can still take a render half way, if the main thread is mounting just then.)
 */
export function useWholeWords({
  on,
  floor,
  textScale,
  children,
  base,
  fontScale,
  ref,
}: WholeWordsOptions) {
  const box = useRef<TextRef>(null);
  const words = useRef<TextRef>(null);
  /** Reports still to come from sizes that were measured and never drawn: one each, in order. */
  const unseen = useRef(0);
  // New words or a new text size start at full size.
  const key = `${String(children)}@${String(base.fontSize)}@${String(fontScale)}`;
  const [step, setStep] = useState({ key, shrink: 1, settled: false });
  const { shrink, settled } = step.key === key ? step : { shrink: 1, settled: false };
  const canShrink = on && shrink > floor;
  // A closed section has no width to measure against, so its text is measured as it opens.
  const laidOut = useContext(LaidOutContext);
  const probe = laidOut && canShrink && !settled && textScale > 1 ? wordLines(children) : null;
  const probing = probe !== null;
  const inset = sidePadding(base);

  useImperativeHandle<TextRef | null, TextRef | null>(ref, () => box.current);
  useLayoutEffect(() => {
    if (!probing) {
      return;
    }
    const room = widthOf(box.current) - inset;
    const widest = widthOf(words.current);
    if (room > 0 && widest > room + ROUNDING) {
      unseen.current += 1;
      setStep({ key, shrink: Math.max(floor, shrink * (room / widest) * ROOM), settled: false });
    } else {
      setStep({ key, shrink, settled: true });
    }
  }, [probing, key, shrink, floor, inset]);

  const onLines = (lines: ReadonlyArray<{ text: string }>) => {
    if (unseen.current > 0) {
      unseen.current -= 1;
      return;
    }
    if (!canShrink || !breaksInsideWord(lines.map((line) => line.text))) {
      return;
    }
    setStep({ key, shrink: Math.max(floor, shrink * WHOLE_WORDS_STEP), settled: true });
  };

  return { shrink, probe, box, words, onLines };
}

/** A text's laid-out width; 0 before it has one, and where there is no layout (tests). */
function widthOf(text: TextRef | null): number {
  return text?.getBoundingClientRect?.().width ?? 0;
}
