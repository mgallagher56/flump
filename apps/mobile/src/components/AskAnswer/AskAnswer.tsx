import { ASK_COPY, slotLabel } from "@flump/api-contract";
import type { AskShownBlock, AskShownPiece } from "@flump/api-contract";
import { REPORT_AI_ANSWER } from "@flump/copy/feedback";
import { HIDE_AMOUNTS } from "@flump/copy/settings";
import { formatPercent } from "@flump/format";
import { useMemo, useState } from "react";
import type { Ref } from "react";
import { View } from "react-native";
import { useAmountsHidden } from "../../theme/hideAmounts";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { formatPounds } from "../Money/Money";
import { Text } from "../Text/Text";
import type { TextRef } from "../Text/Text";
import { createStyles } from "./AskAnswer.styles";

type SlotPiece = Extract<AskShownPiece, { slot: string }>;

/** Whole pounds without pence, anything else to the penny (web's `penceFor`). */
const penceFor = (value: number): 0 | 2 => (Number.isInteger(value) ? 0 : 2);

/**
 * A percent to as many places as it has, at most two: 62%, 62.5%, 62.25% (web's `placesFor`).
 * Counted in whole hundredths, so 1.1 keeps its one place.
 */
const placesFor = (value: number): 0 | 1 | 2 => {
  const hundredths = Math.round(Math.abs(value) * 100);
  if (hundredths % 100 === 0) {
    return 0;
  }
  return hundredths % 10 === 0 ? 1 : 2;
};

/** One filled slot as drawn and as a screen reader hears it. */
interface ShownSlot {
  text: string;
  spoken: string;
}

/**
 * A filled slot in Flump's formats (en-GB): amounts as `Money` draws them, so where amounts are
 * hidden an amount is the one fixed mask, heard as "Hidden"; percents, months and labels as words.
 */
function slotText(piece: SlotPiece, hidden: boolean): ShownSlot {
  const { kind, value } = piece;
  if (kind === "money" && typeof value === "number") {
    if (hidden) {
      return { text: HIDE_AMOUNTS.mask, spoken: HIDE_AMOUNTS.spoken };
    }
    const text = formatPounds(value, penceFor(value));
    return { text, spoken: text.replace(/^-/, "minus ") };
  }
  if (kind === "percent" && typeof value === "number") {
    const text = formatPercent(value, { fractionDigits: placesFor(value) });
    return { text, spoken: text };
  }
  if (kind === "months" && typeof value === "number") {
    const text = `${value} ${value === 1 ? "month" : "months"}`;
    return { text, spoken: text };
  }
  return { text: String(value), spoken: String(value) };
}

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

/**
 * One run of words and slots as one tabular `Text`: one string, so where a heading steps smaller to
 * keep a word whole its figures step with it. Its spoken name joins the words with each slot as
 * heard, so a hidden amount is "Hidden", not the mask.
 */
function Pieces({
  pieces,
  hidden,
  textStyle,
  header = false,
  focusRef,
}: {
  pieces: ReadonlyArray<AskShownPiece>;
  hidden: boolean;
  textStyle: "body.md" | "heading.sm";
  header?: boolean;
  focusRef?: Ref<TextRef>;
}) {
  const shown = pieces.map((piece) =>
    "slot" in piece ? slotText(piece, hidden) : { text: piece.text, spoken: piece.text },
  );
  return (
    <Text
      ref={focusRef}
      textStyle={textStyle}
      tabular
      accessibilityRole={header ? "header" : undefined}
      accessibilityLabel={shown.map((s) => s.spoken).join("")}
    >
      {shown.map((s) => s.text).join("")}
    </Text>
  );
}

export interface AskAnswerProps {
  blocks: ReadonlyArray<AskShownBlock>;
  /** Back to the page's questions. */
  onAskAnother: () => void;
  /** Opens Send feedback, to report a wrong or harmful answer. */
  onReport: () => void;
  /** Takes the first line, so a screen reader's focus can be moved to the answer when it arrives. */
  focusRef?: Ref<TextRef>;
}

/**
 * An answer to one preset question (web's `AskAnswer`): Flump's blocks with its own figures filled
 * in on the phone, the fixed AI footer, then what was sent (the rounded values the model was given,
 * behind a toggle), a way back to the questions and a way to report the answer.
 */
export function AskAnswer({ blocks, onAskAnother, onReport, focusRef }: AskAnswerProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const hidden = useAmountsHidden();
  const sent = figureSlots(blocks);
  const [sentOpen, setSentOpen] = useState(false);
  return (
    <View style={styles.base} testID="ask-answer">
      {blocks.map((block, i) => {
        if (block.kind === "heading") {
          return (
            <Pieces
              key={i}
              header
              focusRef={i === 0 ? focusRef : undefined}
              hidden={hidden}
              pieces={block.pieces}
              textStyle="heading.sm"
            />
          );
        }
        if (block.kind === "list") {
          return (
            <View key={i} style={styles.list}>
              {block.items.map((item, j) => (
                <View key={j} style={styles.item}>
                  <Text accessible={false} importantForAccessibility="no">
                    •
                  </Text>
                  <View style={styles.itemText}>
                    <Pieces hidden={hidden} pieces={item} textStyle="body.md" />
                  </View>
                </View>
              ))}
            </View>
          );
        }
        return (
          <Pieces
            key={i}
            focusRef={i === 0 ? focusRef : undefined}
            hidden={hidden}
            pieces={block.pieces}
            textStyle="body.md"
          />
        );
      })}
      <Text textStyle="body.sm" color="secondary" testID="ask-answer-footer">
        {ASK_COPY.answerFooter}
      </Text>
      {sent.length > 0 ? (
        <View style={styles.sent} testID="ask-sent">
          <Button
            label={ASK_COPY.sentHeading}
            variant="link"
            size="inline"
            accessibilityState={{ expanded: sentOpen }}
            testID="ask-sent-toggle"
            style={styles.start}
            onPress={() => setSentOpen((open) => !open)}
          />
          {sentOpen
            ? sent.map((piece) => {
                // The value the model was given (rounded), not the exact one shown above.
                const value = slotText(piece, hidden);
                return (
                  <View key={piece.slot} style={styles.sentRow} testID={`ask-sent-${piece.slot}`}>
                    <Text textStyle="body.sm" color="secondary" style={styles.sentLabel}>
                      {slotLabel(piece.slot)}
                    </Text>
                    <Text textStyle="body.sm" tabular accessibilityLabel={value.spoken}>
                      {value.text}
                    </Text>
                  </View>
                );
              })
            : null}
        </View>
      ) : null}
      <Button
        label={ASK_COPY.askAnother}
        variant="secondary"
        size="sm"
        testID="ask-another"
        style={styles.start}
        onPress={onAskAnother}
      />
      <Button
        label={REPORT_AI_ANSWER}
        variant="link"
        size="inline"
        accessibilityRole="link"
        testID="ask-report"
        style={styles.start}
        onPress={onReport}
      />
    </View>
  );
}
