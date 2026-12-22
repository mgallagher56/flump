import { FIELD_ERRORS } from "@flump/copy/accountForms";
import {
  TOOL_NUMBER_ERROR,
  TOOL_WHOLE_NUMBER_ERROR,
  toolLimitError,
  toolPercentError,
} from "@flump/copy/calculators";
import { holdAtLimit } from "@flump/finance-engine/calculators";
import type { ToolLimit } from "@flump/finance-engine/calculators";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { FieldResets, FormField } from "../FormField/FormField";
import { PercentInput } from "../PercentInput/PercentInput";
import { WholeNumberInput } from "../WholeNumberInput/WholeNumberInput";
import { createStyles } from "./ToolInputs.styles";

/** One typed input of a calculator, with the engine's limit for it. */
export interface ToolField<K extends string = string> {
  readonly key: K;
  readonly label: string;
  readonly hint?: string;
  /**
   * Pounds, a percentage, a whole number (months, years), or a number with up to two decimal
   * places and no % (a term in years that may hold part of a year, an income multiple: S22).
   */
  readonly kind: "money" | "percent" | "whole" | "number";
  /** Decimal places a percentage takes (web's slider `fractionDigits`). Defaults to 2. */
  readonly decimals?: number;
  /** A number's unit after it ("years"), which screen readers skip. None when left out. */
  readonly unit?: string;
  /** The engine's range for this input (`*_LIMITS`). */
  readonly limit: ToolLimit;
  /** The value as typed, or null while blank. Blank is never 0 on screen. */
  readonly value: number | null;
  /**
   * Leaves the words as typed while the field has focus, so a held figure or a fallback from
   * outside shows only once focus leaves. On by default; set to false to replace the words at once.
   */
  readonly keepTextWhileFocused?: boolean;
}

export interface ToolInputsProps<K extends string = string> {
  fields: ReadonlyArray<ToolField<K>>;
  /**
   * Called with the typed value held inside its limit, or null while blank. Not called while the
   * text cannot be read, so the tool keeps its last readable value.
   */
  onChange: (key: K, value: number | null) => void;
  /**
   * Fields that open already held at their limit, saying so, as after typing past it: each one's
   * value is the figure held. For the dev gallery and tests; a screen leaves it out.
   */
  startsHeld?: ReadonlyArray<K>;
  /** Each field's test id is `<testID>-<key>`. Defaults to "tool-inputs". */
  testID?: string;
}

/** Decimal places a plain number takes and shows. */
const NUMBER_DECIMALS = 2;

/**
 * Whether a field holds words it cannot read ("24.95" where one decimal place is taken, "1.234"
 * in pounds): the input reports null, as it does for blank, but the text is not blank.
 */
export const cannotRead = (value: number | null, text: string): boolean =>
  value === null && text.trim() !== "";

/**
 * Whether a figure below its minimum waits for focus to leave before it is held: "3" may be on its
 * way to "30" (a term from 5 years), so rewriting it to the minimum would fight the typing. A lone 0
 * in a whole number leads nowhere, so it is held at once (S14's months from 1, as before).
 */
const waitsForMinimum = (value: number, limit: ToolLimit, kind: ToolField["kind"]): boolean =>
  value < limit.min && (kind !== "whole" || value > 0);

/** What to type in a field that cannot be read, in the form's error style. */
export const unreadableError = (kind: ToolField["kind"], decimals = 2): string =>
  kind === "money"
    ? FIELD_ERRORS.amount
    : kind === "percent"
      ? toolPercentError(decimals)
      : kind === "number"
        ? TOOL_NUMBER_ERROR
        : TOOL_WHOLE_NUMBER_ERROR;

/** The set with `key` in it or out of it, the same set when nothing changes. */
export function withKey<K>(set: ReadonlySet<K>, key: K, present: boolean): ReadonlySet<K> {
  if (set.has(key) === present) {
    return set;
  }
  const next = new Set(set);
  if (present) {
    next.add(key);
  } else {
    next.delete(key);
  }
  return next;
}

/** What `useUnreadable` gives a form: which fields hold words it cannot read, and their handlers. */
interface Unreadable<K extends string> {
  /** Whether the field holds words it cannot read. */
  has: (key: K) => boolean;
  /**
   * An input's `onValueChange` that marks the field while its words cannot be read and passes
   * anything readable (blank as null) to `apply`, so the form keeps its last readable figure
   * (or, with `blankWhileUnread`, passes null for them too).
   */
  read: (
    key: K,
    apply: (value: number | null, text: string) => void,
  ) => (value: number | null, text: string) => void;
  /** Clears every field's mark, as a reset does. */
  clear: () => void;
}

/**
 * The fields of a what-if that hold words they cannot read (S18 ruling 7). `values` is each field's
 * figure as the form holds it: a figure that changes from outside (a reset, a button) clears that
 * field's mark, as the words it described are gone.
 *
 * A form keeps its last readable figure under the error unless it passes `blankWhileUnread`: then
 * words it cannot read count as blank. That is for a form where typing passes through a readable
 * figure nobody meant ("1" on the way to "1.5"), which would stand as its answer.
 */
export function useUnreadable<K extends string>(
  values: { readonly [P in K]: number | null },
  { blankWhileUnread = false }: { blankWhileUnread?: boolean } = {},
): Unreadable<K> {
  // Each marked field, with the figure the form held when its words could not be read.
  const [marked, setMarked] = useState<ReadonlyMap<K, number | null>>(() => new Map());
  // A reset of the what-if around the form draws its fields afresh; their marks go with them.
  const resets = useContext(FieldResets);
  const [seenResets, setSeenResets] = useState(resets);
  if (resets !== seenResets) {
    setSeenResets(resets);
    setMarked(new Map());
  }
  const stale = [...marked.keys()].filter((key) => !Object.is(marked.get(key), values[key]));
  if (stale.length > 0) {
    setMarked((was) => new Map([...was].filter(([key]) => !stale.includes(key))));
  }
  return {
    has: (key) => marked.has(key) && !stale.includes(key),
    read: (key, apply) => (value, text) => {
      const unread = cannotRead(value, text);
      const held = blankWhileUnread ? null : values[key];
      setMarked((was) => {
        if (unread === was.has(key)) {
          return was;
        }
        const next = new Map(was);
        if (unread) {
          next.set(key, held);
        } else {
          next.delete(key);
        }
        return next;
      });
      if (!unread || blankWhileUnread) {
        apply(value, text);
      }
    },
    clear: () => setMarked(new Map()),
  };
}

/**
 * A calculator's typed inputs (E12 S14 ruling 8): a field per engine limit in place of web's
 * sliders. A value above the limit is held at the limit (the engine's `holdAtLimit`), as S11 and
 * S12's what-ifs. Each field keeps the typed words while it has focus and shows the held figure
 * once focus leaves. A value below the minimum that typing may still grow out of is not sent while
 * typing (the tool keeps its last figure) and is held at the minimum when focus leaves, so the
 * words are never rewritten mid-entry (`waitsForMinimum`). A blank field stays blank and the
 * engine reads it as 0. Text the field cannot
 * read is not sent: the tool keeps the last figure it could read, and the field says what to type,
 * so the outcome never shows £0 for words on screen. It reads and writes the tool's own state
 * only: nothing is saved or sent.
 */
export function ToolInputs<K extends string>({
  fields,
  onChange,
  startsHeld = [],
  testID = "tool-inputs",
}: ToolInputsProps<K>) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [unreadable, setUnreadable] = useState<ReadonlySet<K>>(() => new Set());
  // A reset of the what-if around it draws the fields afresh; words they could not read go too.
  const resets = useContext(FieldResets);
  const [seenResets, setSeenResets] = useState(resets);
  if (resets !== seenResets) {
    setSeenResets(resets);
    setUnreadable(new Set());
  }
  // Each field whose typed figure is outside its limit, with the figure the tool uses instead, so
  // the field says so (S22 device check: 4009 years became 40 with no word).
  const [held, setHeld] = useState<ReadonlyMap<K, number>>(
    () =>
      new Map(
        fields.flatMap((field) =>
          startsHeld.includes(field.key) && field.value !== null ? [[field.key, field.value]] : [],
        ),
      ),
  );
  // The field whose figure was just held as focus left: its own report of the held figure that
  // follows keeps the line, which only new typing clears.
  const heldOnBlur = useRef<K | null>(null);
  // The figure last sent for each field, and each field's value as last seen: a value that changes
  // to anything but the figure sent came from outside (a fallback, a refresh), and a held line no
  // longer describes it, so it goes, as it does for new typing.
  const sent = useRef(new Map<K, number | null>());
  const seen = useRef(new Map<K, number | null>());
  useEffect(() => {
    const fromOutside = fields
      .filter(
        (field) =>
          seen.current.has(field.key) &&
          seen.current.get(field.key) !== field.value &&
          sent.current.get(field.key) !== field.value,
      )
      .map((field) => field.key);
    seen.current = new Map(fields.map((field) => [field.key, field.value]));
    if (fromOutside.length === 0) {
      return;
    }
    setHeld((was) => {
      if (!fromOutside.some((key) => was.has(key))) {
        return was;
      }
      const next = new Map(was);
      for (const key of fromOutside) {
        next.delete(key);
      }
      return next;
    });
  }, [fields]);
  const markHeld = (key: K, to: number | null) =>
    setHeld((was) => {
      if (was.get(key) === (to ?? undefined)) {
        return was;
      }
      const next = new Map(was);
      if (to === null) {
        next.delete(key);
      } else {
        next.set(key, to);
      }
      return next;
    });
  return (
    <View style={styles.base} testID={testID}>
      {fields.map((field) => {
        const change = (value: number | null, text: string) => {
          const unread = cannotRead(value, text);
          setUnreadable((was) => withKey(was, field.key, unread));
          if (heldOnBlur.current === field.key) {
            heldOnBlur.current = null;
          } else if (unread || value === null || waitsForMinimum(value, field.limit, field.kind)) {
            markHeld(field.key, null);
          } else {
            const within = holdAtLimit(value, field.limit);
            markHeld(field.key, within === value ? null : within);
          }
          if (unread || (value !== null && waitsForMinimum(value, field.limit, field.kind))) {
            return;
          }
          const next = value === null ? null : holdAtLimit(value, field.limit);
          sent.current.set(field.key, next);
          onChange(field.key, next);
        };
        const holdOnBlur = (value: number) => {
          const within = holdAtLimit(value, field.limit);
          if (within !== value) {
            heldOnBlur.current = field.key;
            markHeld(field.key, within);
          }
          return within;
        };
        const heldAt = held.get(field.key);
        const keepText = field.keepTextWhileFocused ?? true;
        const common = {
          value: field.value,
          onValueChange: change,
          accessibilityLabel: field.label,
          accessibilityHint: field.hint,
          testID: `${testID}-${field.key}`,
        };
        return (
          <FormField
            key={field.key}
            label={field.label}
            hint={field.hint}
            error={
              unreadable.has(field.key)
                ? unreadableError(field.kind, field.decimals)
                : heldAt === undefined
                  ? null
                  : toolLimitError(field.kind, field.limit, heldAt, field.unit)
            }
          >
            {field.kind === "money" ? (
              <CurrencyInput {...common} holdOnBlur={holdOnBlur} keepTextWhileFocused={keepText} />
            ) : field.kind === "percent" ? (
              <PercentInput
                {...common}
                decimals={field.decimals ?? 2}
                holdOnBlur={holdOnBlur}
                keepTextWhileFocused={keepText}
              />
            ) : field.kind === "number" ? (
              // Shown to two places, as web's slider (a saved 235 month term reads 19.58).
              <PercentInput
                {...common}
                decimals={NUMBER_DECIMALS}
                suffix={field.unit ?? null}
                holdOnBlur={holdOnBlur}
                keepTextWhileFocused={keepText}
              />
            ) : (
              <WholeNumberInput
                {...common}
                holdOnBlur={holdOnBlur}
                keepTextWhileFocused={keepText}
              />
            )}
          </FormField>
        );
      })}
    </View>
  );
}
