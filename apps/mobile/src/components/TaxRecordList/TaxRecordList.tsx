import {
  categoryShortLabel,
  PER,
  RECEIPT,
  RECEIPT_FILTER,
  RECORD_SEARCH,
  RECORD_TYPE,
  SHOW_FEWER_RECORDS,
  showAllRecords,
  untilDate,
} from "@flump/copy/selfAssessment";
import { getCategoriesForSource } from "@flump/finance-engine/self-assessment";
import type { TaxSource } from "@flump/finance-engine/self-assessment";
import { formatDate } from "@flump/format";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { FormField } from "../FormField/FormField";
import { Icon } from "../Icon/Icon";
import { IconTile } from "../IconTile/IconTile";
import { formatPounds } from "../Money/Money";
import { OptionList } from "../OptionList/OptionList";
import { Pressable } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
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
  /** A receipt is saved with it. */
  hasReceipt?: boolean;
}

export interface TaxRecordListProps {
  records: ReadonlyArray<TaxRecordListItem>;
  /** Opens the record to edit or delete it. */
  onOpen: (id: string) => void;
  /** Defaults to "tax-record-list". */
  testID?: string;
}

/** Law 3: a list over eight rows keeps the rest behind "Show all", and can be searched. */
const VISIBLE_ROWS = 8;

type ReceiptChoice = "all" | "missing";
const RECEIPT_OPTIONS = [
  { value: "all", label: RECEIPT_FILTER.allRecords },
  { value: "missing", label: RECEIPT_FILTER.missing },
] as const satisfies ReadonlyArray<{ value: ReceiptChoice; label: string }>;

type TypeChoice = "all" | TaxRecordListItem["type"];
const TYPE_CHOICES = [
  { value: "all", label: RECORD_SEARCH.allTypes },
  { value: "income", label: RECORD_SEARCH.income },
  { value: "expense", label: RECORD_SEARCH.expenses },
] as const satisfies ReadonlyArray<{ value: TypeChoice; label: string }>;

const lacksReceipt = (record: TaxRecordListItem) => record.type === "expense" && !record.hasReceipt;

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
 * item, that opens the record. A record with a receipt says so after its category, and while some
 * expense has none the list can show only those. A list that holds income and expenses can show one
 * of them. Past eight rows it can be searched by name or category, and the rest wait behind "Show
 * all records". The amount is the record's own; nothing is added up here.
 */
export function TaxRecordList({ records, onOpen, testID = "tax-record-list" }: TaxRecordListProps) {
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
  const [receiptChoice, setReceiptChoice] = useState<ReceiptChoice>("all");
  const [showAll, setShowAll] = useState(false);
  const [query, setQuery] = useState("");
  const [typeChoice, setTypeChoice] = useState<TypeChoice>("all");
  const missing = sorted.filter(lacksReceipt);
  // Each is offered while it would leave something out, and kept while on so it can be turned off.
  const offersFilter =
    receiptChoice === "missing" || (missing.length > 0 && missing.length < sorted.length);
  const offersType =
    typeChoice !== "all" || sorted.some((record) => record.type !== sorted[0]?.type);
  const offersSearch = query !== "" || sorted.length > VISIBLE_ROWS;
  const sought = query.trim().toLowerCase();
  const narrowed = sought !== "" || typeChoice !== "all";
  const listed = (receiptChoice === "missing" ? missing : sorted).filter(
    (record) =>
      (typeChoice === "all" || record.type === typeChoice) &&
      (sought === "" ||
        [record.name, categoryName(record.category, record.source)].some((words) =>
          words.toLowerCase().includes(sought),
        )),
  );
  const shownRecords = showAll ? listed : listed.slice(0, VISIBLE_ROWS);
  return (
    <View style={styles.base} testID={testID}>
      {offersSearch ? (
        <FormField label={RECORD_SEARCH.label} hint={RECORD_SEARCH.placeholder}>
          <TextField
            value={query}
            onChangeText={setQuery}
            accessibilityLabel={RECORD_SEARCH.label}
            autoComplete="off"
            autoCapitalize="none"
            testID={`${testID}-search`}
          />
        </FormField>
      ) : null}
      {offersType ? (
        <OptionList
          label={RECORD_SEARCH.type}
          labelHidden
          variant="segmented"
          options={TYPE_CHOICES}
          value={typeChoice}
          onChange={setTypeChoice}
          testID={`${testID}-type`}
        />
      ) : null}
      {offersFilter ? (
        <OptionList
          label={RECEIPT_FILTER.label}
          labelHidden
          variant="segmented"
          options={RECEIPT_OPTIONS}
          value={receiptChoice}
          onChange={setReceiptChoice}
          testID={`${testID}-receipts`}
        />
      ) : null}
      {listed.length === 0 ? (
        <Text color="secondary" accessibilityLiveRegion="polite" testID={`${testID}-none`}>
          {narrowed ? RECORD_SEARCH.noMatch : RECEIPT_FILTER.none}
        </Text>
      ) : (
        <Card padding="none">
          {shownRecords.map((record, i) => {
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
            }${record.hasReceipt ? RECEIPT.attached : ""}`;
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
      )}
      {listed.length > VISIBLE_ROWS ? (
        <Button
          label={showAll ? SHOW_FEWER_RECORDS : showAllRecords(listed.length)}
          variant="secondary"
          size="sm"
          testID={`${testID}-toggle`}
          onPress={() => setShowAll((was) => !was)}
        />
      ) : null}
    </View>
  );
}
