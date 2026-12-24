import {
  CALCULATED_FIGURES,
  calculatedFigureAmount,
  calculatedFigureLabel,
  calculatedFigureLines,
  forAccount,
  rateDatesLabel,
  rateDatesOnlyLine,
} from "@flump/copy/calculatedFigures";
import type {
  CalculatedInterestOffer,
  RateDatesOnly,
  RateDatesTarget,
} from "@flump/finance-engine/self-assessment";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { IconTile } from "../IconTile/IconTile";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { Text } from "../Text/Text";
import { createStyles } from "./CalculatedFigures.styles";

export interface CalculatedFiguresProps {
  /** The figures to offer (`calculatedInterestOffers`). */
  offers: ReadonlyArray<CalculatedInterestOffer>;
  /** Buy-to-let mortgages with no estimate this year, so their rate dates stay in reach. */
  rateDatesOnly: ReadonlyArray<RateDatesOnly>;
  taxYear: string;
  /** Adds the figure as a record linked to its account. */
  onAdd: (offer: CalculatedInterestOffer) => void;
  onEditRateDates: (target: RateDatesTarget) => void;
  /** The account whose figure is being saved: its button says so and the others wait. */
  adding?: string | null;
  /** Defaults to "calculated-figures". */
  testID?: string;
}

/**
 * Web's "Figures to check": interest worked out from each buy-to-let mortgage and taxable savings
 * account, with what the estimate rests on and its limits. Nothing counts towards the bill until
 * the person adds it. Draws nothing when there is nothing to offer.
 */
export function CalculatedFigures({
  offers,
  rateDatesOnly,
  taxYear,
  onAdd,
  onEditRateDates,
  adding = null,
  testID = "calculated-figures",
}: CalculatedFiguresProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  if (offers.length === 0 && rateDatesOnly.length === 0) {
    return null;
  }
  const rateDates = (target: RateDatesTarget) => (
    <Button
      label={rateDatesLabel(target)}
      accessibilityLabel={forAccount(rateDatesLabel(target), target.accountName)}
      variant="ghost"
      size="sm"
      disabled={adding !== null}
      testID={`${testID}-${target.accountId}-rate-dates`}
      onPress={() => onEditRateDates(target)}
    />
  );
  const card = (
    { accountId, accountName }: Pick<RateDatesTarget, "accountId" | "accountName">,
    mortgage: boolean,
    children: ReactNode,
  ) => (
    <Card key={accountId} padding="lg" testID={`${testID}-${accountId}`}>
      <View style={styles.body}>
        <View style={styles.header}>
          <IconTile
            name={mortgage ? "house" : "piggy-bank"}
            tone={mortgage ? "teal" : "sage"}
            size={32}
          />
          <Text accessibilityRole="header" textStyle="heading.sm" style={styles.name}>
            {accountName}
          </Text>
        </View>
        {children}
      </View>
    </Card>
  );
  return (
    <View style={styles.base} testID={testID}>
      <SectionHeader
        title={CALCULATED_FIGURES.title}
        description={CALCULATED_FIGURES.description}
        tile={{ name: "calculator", tone: "violet" }}
      />
      {offers.map((offer) => {
        const mortgage = offer.kind === "mortgage_interest";
        const label = calculatedFigureLabel(offer.kind, taxYear);
        const amount = calculatedFigureAmount(offer);
        const share = !mortgage && offer.sharePercent < 100 ? CALCULATED_FIGURES.yourShare : null;
        return card(
          offer,
          mortgage,
          <>
            <View
              accessible
              accessibilityLabel={[`${label}: ${amount}`, share].filter(Boolean).join(" ")}
              style={styles.figure}
              testID={`${testID}-${offer.accountId}-figure`}
            >
              <Text textStyle="body.sm" color="secondary" tabular>
                {label}
              </Text>
              <Text textStyle="heading.lg" tabular>
                {amount}
              </Text>
              {share ? (
                <Text textStyle="body.sm" color="secondary">
                  {share}
                </Text>
              ) : null}
            </View>
            {calculatedFigureLines(offer).map((line) => (
              <Text key={line} textStyle="body.sm" color="secondary" tabular>
                {line}
              </Text>
            ))}
            <View style={styles.actions}>
              <Button
                label={CALCULATED_FIGURES.add}
                accessibilityLabel={forAccount(CALCULATED_FIGURES.add, offer.accountName)}
                variant="outline"
                size="sm"
                pending={adding === offer.accountId}
                disabled={adding !== null && adding !== offer.accountId}
                testID={`${testID}-${offer.accountId}-add`}
                onPress={() => onAdd(offer)}
              />
              {mortgage && !offer.closed ? rateDates(offer) : null}
            </View>
          </>,
        );
      })}
      {rateDatesOnly.map((target) =>
        card(
          target,
          true,
          <>
            <Text textStyle="body.sm" color="secondary" tabular>
              {rateDatesOnlyLine(target.reason, taxYear)}
            </Text>
            <View style={styles.actions}>{rateDates(target)}</View>
          </>,
        ),
      )}
    </View>
  );
}
