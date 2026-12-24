import { BREATHING_ROOM_CHOICES, EDITOR, optionHint, spendingHint } from "@flump/copy/budget";
import type { BreathingRoomFixedReason } from "@flump/finance-engine/budget";
import { useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { OFFLINE_EDITS } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { TickBox } from "../TickBox/TickBox";
import { createStyles } from "./BreathingRoomChoices.styles";

type SaveResult = "saved" | "kept" | "conflict" | "failed";

interface SpendingChoice {
  id: string;
  name: string;
  category: string;
  monthly: number;
  /** Why it always counts, or null when its Essential flag decides. */
  fixedReason: BreathingRoomFixedReason | null;
  isEssential: boolean;
  /** Saves the entry's own Essential flag, or null for a line with no saved entry behind it. */
  onChange: ((isEssential: boolean) => Promise<SaveResult>) | null;
}

export interface BreathingRoomChoicesProps {
  spending: ReadonlyArray<SpendingChoice>;
  /** The accounts it may draw on, each at its latest balance. */
  accounts: ReadonlyArray<{ id: string; name: string; balance: number }>;
  income: ReadonlyArray<{ id: string; name: string; monthly: number }>;
  excludedAccountIds: ReadonlyArray<string>;
  keptIncomeIds: ReadonlyArray<string>;
  onSaveExcluded: (accountIds: Array<string>) => Promise<SaveResult>;
  onSaveKept: (incomeIds: Array<string>) => Promise<SaveResult>;
  onDone: () => void;
  /** A change was not saved: the sheet brings the top, which says so, into view. */
  onFailed?: () => void;
  /** Offline, and each change is kept on the phone to send later. */
  savesLater?: boolean;
  /** Defaults to "breathing-room-choices". */
  testID?: string;
}

/** The control being saved: it shows what was asked for until the save ends. */
interface Pending {
  key: string;
  value: boolean;
}

/** Only ids listed here are saved back, so one naming a closed account or a deleted entry goes. */
const listed = (ids: ReadonlyArray<string>, rows: ReadonlyArray<{ id: string }>, but: string) =>
  ids.filter((id) => id !== but && rows.some((row) => row.id === id));

/**
 * Web's `BreathingRoomChoicesDialog`, in a sheet: which spending is essential, which accounts
 * Breathing room draws on and which income would carry on. Each change is saved as it is made, one
 * at a time, so closing the sheet never loses one. The words never suggest which choice is better.
 */
export function BreathingRoomChoices({
  spending,
  accounts,
  income,
  excludedAccountIds,
  keptIncomeIds,
  onSaveExcluded,
  onSaveKept,
  onDone,
  onFailed,
  savesLater = false,
  testID = "breathing-room-choices",
}: BreathingRoomChoicesProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [pending, setPending] = useState<Pending | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const run = async (key: string, value: boolean, save: () => Promise<SaveResult>) => {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setPending({ key, value });
    setError(null);
    try {
      const result = await save();
      if (result === "conflict" || result === "failed") {
        setError(result === "conflict" ? EDITOR.conflict : BREATHING_ROOM_CHOICES.saveFailed);
        onFailed?.();
      }
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  };
  const shown = (key: string, saved: boolean) => (pending?.key === key ? pending.value : saved);

  const group = (heading: string, hint: string, empty: string, rows: ReadonlyArray<ReactNode>) => (
    <View style={styles.group}>
      <Text accessibilityRole="header" textStyle="heading.sm">
        {heading}
      </Text>
      <Text textStyle="body.sm" color="secondary">
        {hint}
      </Text>
      {rows.length > 0 ? <View>{rows}</View> : <Text color="secondary">{empty}</Text>}
    </View>
  );

  return (
    <View style={styles.base} testID={testID}>
      <View style={styles.intro}>
        <Text accessibilityRole="header" textStyle="heading.md">
          {BREATHING_ROOM_CHOICES.title}
        </Text>
        <Text color="secondary">{BREATHING_ROOM_CHOICES.intro}</Text>
        {savesLater ? (
          <InlineAlert tone="info" message={OFFLINE_EDITS.formNote} testID={`${testID}-later`} />
        ) : null}
        {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      </View>
      {group(
        BREATHING_ROOM_CHOICES.spendingHeading,
        BREATHING_ROOM_CHOICES.spendingHint,
        BREATHING_ROOM_CHOICES.noSpending,
        spending.map((row) => {
          const key = `entry-${row.id}`;
          const hint = spendingHint(row.category, row.monthly, row.fixedReason);
          const save = row.fixedReason === null ? row.onChange : null;
          if (save) {
            return (
              <Switch
                key={key}
                label={row.name}
                hint={hint}
                value={shown(key, row.isEssential)}
                busy={pending?.key === key}
                onValueChange={(next) => void run(key, next, () => save(next))}
                testID={`${testID}-${key}`}
              />
            );
          }
          const words = row.fixedReason
            ? hint
            : `${hint}. ${row.isEssential ? BREATHING_ROOM_CHOICES.counted : BREATHING_ROOM_CHOICES.notCounted}`;
          return (
            <View
              key={key}
              accessible
              accessibilityLabel={`${row.name}, ${words}`}
              style={styles.fixed}
              testID={`${testID}-${key}`}
            >
              <Text wholeWords>{row.name}</Text>
              <Text textStyle="body.sm" color="secondary" tabular>
                {words}
              </Text>
            </View>
          );
        }),
      )}
      {group(
        BREATHING_ROOM_CHOICES.accountsHeading,
        BREATHING_ROOM_CHOICES.accountsHint,
        BREATHING_ROOM_CHOICES.noAccounts,
        accounts.map(({ id, name, balance }) => {
          const key = `account-${id}`;
          return (
            <TickBox
              key={key}
              label={name}
              hint={optionHint(balance, false)}
              checked={shown(key, !excludedAccountIds.includes(id))}
              onChange={(drawnOn) => {
                const others = listed(excludedAccountIds, accounts, id);
                void run(key, drawnOn, () => onSaveExcluded(drawnOn ? others : [...others, id]));
              }}
              testID={`${testID}-${key}`}
            />
          );
        }),
      )}
      {group(
        BREATHING_ROOM_CHOICES.incomeHeading,
        BREATHING_ROOM_CHOICES.incomeHint,
        BREATHING_ROOM_CHOICES.noIncome,
        income.map(({ id, name, monthly }) => {
          const key = `income-${id}`;
          return (
            <TickBox
              key={key}
              label={name}
              hint={optionHint(monthly, true)}
              checked={shown(key, keptIncomeIds.includes(id))}
              onChange={(keep) => {
                const others = listed(keptIncomeIds, income, id);
                void run(key, keep, () => onSaveKept(keep ? [...others, id] : others));
              }}
              testID={`${testID}-${key}`}
            />
          );
        }),
      )}
      <Button
        label={BREATHING_ROOM_CHOICES.done}
        pending={pending !== null}
        testID={`${testID}-done`}
        onPress={onDone}
      />
    </View>
  );
}
