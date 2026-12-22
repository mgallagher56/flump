import { categoryShortLabel, PER, RECORD_TYPE, untilDate } from "@flump/copy/selfAssessment";
import { getCategoriesForSource } from "@flump/finance-engine/self-assessment";
import type { TaxSource } from "@flump/finance-engine/self-assessment";
import { formatDate } from "@flump/format";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Card } from "../Card/Card";
import { Icon } from "../Icon/Icon";
import { IconTile } from "../IconTile/IconTile";
import { formatPounds } from "../Money/Money";
import { Pressable } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import { createStyles } from "./TaxRecordList.styles";

/** The fields a row shows. */
interface TaxRecordListItem {
  id: string;
  name: string;
  source: TaxSource;
  type: "income" | "expense";
  category: string;
  amount: number;
  frequency: "one-off" | "monthly" | "annual";
  date: string;
  endDate: string | null;
}

export interface TaxRecordListProps {
  records: ReadonlyArray<TaxRecordListItem>;
  /** Read before the rows, as web's table caption ("Self-employed records for 2026/27"). */
  caption?: string;
  /** Opens the record to edit or delete it. */
  onOpen: (id: string) => void;
  /** Defaults to "tax-record-list". */
  testID?: string;
}

/** Web's `categoryName`: the category's short name, or its id when no list holds it. */
const categoryName = (id: string, source: TaxSource) => {
  const category = getCategoriesForSource(source).find((c) => c.id === id);
  return category ? categoryShortLabel(category) : id;
};

/** "6 Apr 2026", as web's short date; a date it cannot read shows as it is. */
const shortDate = (iso: string) => formatDate(iso, { placeholder: iso });

/**
 * Tax records as rows, as web's `TaxRecordsTable` on a phone: the newest first (web's starting
 * sort, by name within a date), each row the name, its category (and end date) and the amount as
 * entered with how often it is paid, an expense with a minus, and the type's seal before it. Each row is one control, read as one
 * item, that opens the record. The amount is the record's own; nothing is added up here.
 */
export function TaxRecordList({
  records,
  caption,
  onOpen,
  testID = "tax-record-list",
}: TaxRecordListProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // At large text the seal keeps its size and the amount goes under the name, as the source rows
  // do, so the name keeps the row's width rather than breaking mid-word.
  const stacked = useLargeText();
  const sorted = useMemo(
    () =>
      [...records].sort(
        (a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name, "en-GB"),
      ),
    [records],
  );
  return (
    <View style={styles.base} testID={testID}>
      {caption ? (
        <Text textStyle="label.md" color="secondary">
          {caption}
        </Text>
      ) : null}
      <Card padding="none">
        {sorted.map((record, i) => {
          // The shared formatter's sign, as web's `Money` shows an expense: "-£245.50", and an
          // amount that rounds to nothing is never "-£0".
          const amount = formatPounds(
            record.type === "income" ? record.amount : -record.amount,
            Number.isInteger(record.amount) ? 0 : 2,
          );
          const spokenAmount = amount.replace(/^-/, "minus ");
          const amountView = (
            <View style={stacked ? styles.amountStacked : styles.amount}>
              <Text tabular testID={`${testID}-${record.id}-amount`}>
                {amount}
              </Text>
              {PER[record.frequency] ? (
                <Text textStyle="body.sm" color="secondary">
                  {PER[record.frequency]}
                </Text>
              ) : null}
            </View>
          );
          const per = PER[record.frequency];
          const detail = `${categoryName(record.category, record.source)}${
            record.endDate ? untilDate(shortDate(record.endDate)) : ""
          }`;
          return (
            <Pressable
              key={record.id}
              accessibilityRole="button"
              accessibilityLabel={[
                record.name,
                RECORD_TYPE[record.type],
                detail,
                per ? `${spokenAmount} ${per}` : spokenAmount,
              ].join(", ")}
              style={({ pressed }) => [
                styles.row,
                stacked ? styles.rowStacked : null,
                i > 0 ? styles.divided : null,
                pressed ? styles.pressed : null,
              ]}
              testID={`${testID}-${record.id}`}
              onPress={() => onOpen(record.id)}
            >
              {/* Web's seal: coins in sage for income, a receipt in sky for an expense. The
                  label says the type in words; the minus says it in the amount. */}
              <IconTile
                growWithText={!stacked}
                name={record.type === "income" ? "hand-coins" : "receipt"}
                size={32}
                tone={record.type === "income" ? "sage" : "sky"}
              />
              <View style={styles.label} testID={`${testID}-${record.id}-words`}>
                <Text>{record.name}</Text>
                <Text textStyle="body.sm" color="secondary" tabular>
                  {detail}
                </Text>
                {stacked ? amountView : null}
              </View>
              {stacked ? null : amountView}
              <Icon name="chevron-right" size="sm" />
            </Pressable>
          );
        })}
      </Card>
    </View>
  );
}
