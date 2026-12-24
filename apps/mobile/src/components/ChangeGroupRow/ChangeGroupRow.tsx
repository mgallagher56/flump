import { groupDates, groupTitle, REVIEW_TABLE, reviewAmount } from "@flump/copy/importReview";
import { reviewCells, tickState } from "@flump/finance-engine/imports";
import type { ChangeField, ReviewGroup } from "@flump/finance-engine/imports";
import { useMemo } from "react";
import { View } from "react-native";
import { ACTION_HEADING, changeTitle } from "../../copy/imports";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import { Text } from "../Text/Text";
import { TickBox } from "../TickBox/TickBox";
import { createStyles } from "./ChangeGroupRow.styles";

export interface ChangeGroupRowProps {
  group: ReviewGroup;
  ticked: ReadonlySet<string>;
  /** Ticks or unticks every row of the group. */
  onToggleAll: (checked: boolean) => void;
  /** Its rows are listed under it. */
  open: boolean;
  /** Left out while the rows must stay in view, as after one of them changed. */
  onToggleOpen?: () => void;
  disabled?: boolean;
  /** Defaults to `change-group-<its first row's ref>`. */
  testID?: string;
}

/** Plain new records summed up in one row: how many, their dates and total, and the largest. */
export function ChangeGroupRow({
  group,
  ticked,
  onToggleAll,
  open,
  onToggleOpen,
  disabled = false,
  testID,
}: ChangeGroupRowProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { rows, largest, dates, total, amountFormat } = group;
  const id = testID ?? `change-group-${rows[0]?.ref ?? group.key}`;
  const title = groupTitle(group);
  const state = tickState(rows, ticked);
  const amountAt = (field: ChangeField | undefined) => {
    const cells = rows.map(reviewCells).find((c) => c.date === field);
    const value = cells?.amount?.after;
    return typeof value === "number" ? reviewAmount(value, amountFormat) : "";
  };
  const most = largest ? reviewCells(largest).amount?.after : null;
  const hint = [
    REVIEW_TABLE.entries(rows.length),
    total !== null && largest && typeof most === "number"
      ? REVIEW_TABLE.largest(changeTitle(largest), reviewAmount(most, amountFormat))
      : null,
  ]
    .filter((text) => text !== null)
    .join("\n");
  const span = groupDates(group);
  const show = open ? REVIEW_TABLE.hide(rows.length) : REVIEW_TABLE.show(rows.length);
  return (
    <View style={styles.base} testID={id}>
      <TickBox
        label={title}
        hint={hint}
        checked={state === "all"}
        mixed={state === "some"}
        disabled={disabled}
        onChange={() => onToggleAll(state !== "all")}
        testID={`${id}-tick`}
      />
      <View style={styles.under}>
        <View style={styles.figures}>
          {span ? <Text tabular>{span}</Text> : null}
          <Text tabular testID={`${id}-total`}>
            {total === null
              ? `${amountAt(dates?.first)} to ${amountAt(dates?.last)}`
              : `${reviewAmount(total, amountFormat)} ${REVIEW_TABLE.inTotal}`}
          </Text>
        </View>
        <View style={styles.outcome}>
          <StatusBadge
            label={state === "none" ? REVIEW_TABLE.skipped : ACTION_HEADING.add}
            tone={state === "none" ? "neutral" : "info"}
          />
          {state === "some" ? (
            <Text textStyle="body.sm" color="secondary" tabular>
              {`${rows.filter((r) => ticked.has(r.ref)).length} of ${rows.length}`}
            </Text>
          ) : null}
        </View>
        {onToggleOpen ? (
          <View style={styles.show}>
            <Button
              label={show}
              accessibilityLabel={`${show} in ${title}`}
              accessibilityState={{ expanded: open }}
              variant="link"
              size="sm"
              testID={`${id}-show`}
              onPress={onToggleOpen}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}
