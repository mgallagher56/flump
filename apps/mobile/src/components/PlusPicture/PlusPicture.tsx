import { FREE_PLAN_LIMITS } from "@flump/business-details";
import { PLAN_NAMES } from "@flump/copy/planNames";
import {
  EXAMPLE_INVOICES,
  EXAMPLE_LEFT_OVER,
  EXAMPLE_NEXT_DATES,
  EXAMPLE_RECEIPTS,
  PLUS_PICTURES,
  plusExampleChat,
  plusExamplePlans,
} from "@flump/copy/plusExample";
import { formatCurrency } from "@flump/format";
import { Fragment, useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Card } from "../Card/Card";
import { SAID_BY_CHART } from "../ChartFigure/ChartFigure";
import { FillBar } from "../FillBar/FillBar";
import { Icon } from "../Icon/Icon";
import type { IconColor } from "../Icon/Icon.styles";
import { IconTile } from "../IconTile/IconTile";
import type { IconTileProps } from "../IconTile/IconTile";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import { Text } from "../Text/Text";
import { createStyles } from "./PlusPicture.styles";

type PlusPictureName = "plans" | "nextYears" | "chat" | "invoices" | "receipts" | "workToCheck";

export interface PlusPictureProps {
  picture: PlusPictureName;
  testID?: string;
}

const DATE_TILES: Readonly<
  Record<
    (typeof EXAMPLE_NEXT_DATES)[number]["area"],
    Readonly<Pick<IconTileProps, "name" | "tone">>
  >
> = {
  budget: { name: "receipt", tone: "rose" },
  savings: { name: "piggy-bank", tone: "sage" },
  mortgage: { name: "house", tone: "teal" },
  debt: { name: "credit-card", tone: "apricot" },
};

function useStyles() {
  const theme = useTheme();
  return useMemo(() => createStyles(theme), [theme]);
}

function Plans() {
  const styles = useStyles();
  const { yours, withPlan } = EXAMPLE_LEFT_OVER;
  return (
    <Card>
      <Text textStyle="heading.sm">{PLAN_NAMES.yourPlans}</Text>
      <View style={styles.stack}>
        {plusExamplePlans().map(([name, change], place) => (
          <View key={name} style={[styles.item, place === 0 ? styles.picked : null]}>
            <Text textStyle="label.md">{name}</Text>
            <Text textStyle="body.sm" color="secondary" tabular>
              {change}
            </Text>
          </View>
        ))}
      </View>
      <Text textStyle="body.sm" color="secondary" tabular>
        {PLUS_PICTURES.leftOver}
      </Text>
      <StatusBadge label={PLAN_NAMES.illustration} />
      {(
        [
          [PLAN_NAMES.yours, yours],
          [PLAN_NAMES.withPlan, withPlan],
        ] as const
      ).map(([name, amount]) => (
        <View key={name} style={styles.stack}>
          <View style={styles.figure}>
            <Text textStyle="label.md">{name}</Text>
            <Text textStyle="label.md" style={styles.amount}>
              {formatCurrency(amount)}
            </Text>
          </View>
          <FillBar percent={(100 * amount) / withPlan} />
        </View>
      ))}
    </Card>
  );
}

function NextYears() {
  const styles = useStyles();
  return (
    <Card>
      <Text textStyle="heading.sm">{PLAN_NAMES.nextFewYears}</Text>
      {EXAMPLE_NEXT_DATES.map(({ when, what, area, isEstimate }) => (
        <View key={what} style={styles.row}>
          <IconTile {...DATE_TILES[area]} growWithText={false} />
          <View style={styles.words}>
            <Text textStyle="label.md">{what}</Text>
            <Text textStyle="body.sm" color="secondary" tabular>
              {when}
            </Text>
            {isEstimate ? <StatusBadge label={PLAN_NAMES.estimate} /> : null}
          </View>
        </View>
      ))}
    </Card>
  );
}

function Chat() {
  const styles = useStyles();
  return (
    <Card>
      <Text textStyle="label.sm" color="secondary">
        {PLUS_PICTURES.aiApp}
      </Text>
      {plusExampleChat().map(({ question, answer: [before, figure, after] }) => (
        <Fragment key={question}>
          <View style={[styles.said, styles.byPerson]}>
            <Text>{question}</Text>
          </View>
          <View style={[styles.said, styles.byApp]}>
            <Text tabular>
              {before}
              <Text textStyle="label.md" tabular>
                {figure}
              </Text>
              {after}
            </Text>
          </View>
        </Fragment>
      ))}
    </Card>
  );
}

function Invoices() {
  const styles = useStyles();
  const largeText = useLargeText();
  const free = FREE_PLAN_LIMITS.invoicesPerMonth;
  const month = (title: string, first: number) => (
    <Card style={[styles.month, largeText ? styles.monthStacked : null]}>
      <Text textStyle="label.md" tabular>
        {title}
      </Text>
      <View style={styles.stack}>
        {EXAMPLE_INVOICES.slice(first, first + free).map(([client, amount]) => (
          <View key={client} style={[styles.item, first > 0 ? styles.picked : null]}>
            <Text textStyle="body.sm" color="secondary">
              {client}
            </Text>
            <Text textStyle="label.md" style={styles.amount}>
              {formatCurrency(amount)}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
  return (
    <View style={[styles.months, largeText ? styles.monthsStacked : null]}>
      {month(PLUS_PICTURES.freeInvoices(free), 0)}
      {month(PLUS_PICTURES.plusInvoices, free)}
    </View>
  );
}

function ReceiptIcons({ count, color }: { count: number; color: IconColor }) {
  const styles = useStyles();
  return (
    <View style={styles.receipts}>
      {Array.from({ length: count }, (_, place) => (
        <Icon key={place} name="receipt" size="md" color={color} />
      ))}
    </View>
  );
}

function Receipts() {
  const free = FREE_PLAN_LIMITS.receiptsPerTaxYear;
  return (
    <Card>
      <Text textStyle="label.md" tabular>
        {PLUS_PICTURES.receipts}
      </Text>
      <ReceiptIcons count={free} color="secondary" />
      <Text textStyle="body.sm" color="secondary" tabular>
        {PLUS_PICTURES.freeReceipts(free)}
      </Text>
      <ReceiptIcons count={EXAMPLE_RECEIPTS - free} color="teal" />
      <Text textStyle="body.sm" color="secondary">
        {PLUS_PICTURES.plusReceipts}
      </Text>
    </Card>
  );
}

function WorkToCheck() {
  return (
    <Card>
      <Text textStyle="label.md" tabular>
        {PLUS_PICTURES.toCheck}
      </Text>
      <Text textStyle="body.sm" color="secondary">
        {PLUS_PICTURES.toCheckHint}
      </Text>
    </Card>
  );
}

const PICTURES: Readonly<Record<PlusPictureName, () => ReactNode>> = {
  plans: Plans,
  nextYears: NextYears,
  chat: Chat,
  invoices: Invoices,
  receipts: Receipts,
  workToCheck: WorkToCheck,
};

/** A picture of something Flump Plus adds, as web's `PlusPictures`. The words beside it say it. */
export function PlusPicture({ picture, testID = `plus-picture-${picture}` }: PlusPictureProps) {
  const Picture = PICTURES[picture];
  return (
    <View {...SAID_BY_CHART} pointerEvents="none" testID={testID}>
      <Picture />
    </View>
  );
}
