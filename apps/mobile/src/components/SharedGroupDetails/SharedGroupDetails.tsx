import type { SharedSplitGroupResponse } from "@flump/api-contract";
import {
  BALANCE_WORDS,
  groupTotalLine,
  lookingAsLine,
  moneyIn,
  NOT_IN_IT,
  originalLine,
  paidByLine,
  paidLine,
  paysLine,
  SPLIT_GROUP_PAGE,
  SPLIT_GUEST as COPY,
  SPLIT_PHONE,
  splitPersonName,
  yourCostLine,
  yourPartLine,
} from "@flump/copy/splitCosts";
import { groupStanding } from "@flump/finance-engine/split-costs";
import { formatDate } from "@flump/format";
import { useEffect, useMemo, useRef } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { focusScreenReader } from "../../device/focusScreenReader";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { EmptyState } from "../EmptyState/EmptyState";
import { HeroFigure } from "../HeroFigure/HeroFigure";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { SplitRow } from "../SplitRow/SplitRow";
import { Text } from "../Text/Text";
import type { TextRef } from "../Text/Text";
import { createStyles } from "./SharedGroupDetails.styles";

/** The costs shown before "Show older costs", as in a group of one's own. */
const NEWEST_COSTS = 20;

export interface SharedGroupDetailsProps {
  group: SharedSplitGroupResponse;
  /** Which of the people the reader says they are, or null until they choose. */
  me: string | null;
  onChoose: (personId: string | null) => void;
  /** What the page can offer the reader, under how to settle up. */
  offer?: ReactNode;
  /** Opens the privacy notice's part for people named in a group. */
  onOpenPrivacy: () => void;
}

/** A group for somebody who was sent its link, as web's `/split`. To look at only: nothing saves. */
export function SharedGroupDetails({
  group,
  me,
  onChoose,
  offer,
  onOpenPrivacy,
}: SharedGroupDetailsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const byId = new Map(group.people.map((p) => [p.id, p]));
  const name = (id: string) => splitPersonName(byId.get(id));
  // Somebody who has left since is still a name; one whose name has gone can no longer be chosen.
  const found = me === null ? undefined : byId.get(me);
  const reader = found?.name === null ? undefined : found;
  const readerId = reader?.id ?? null;
  const youIn = (p: { from: string; to: string }) =>
    p.from === readerId ? "from" : p.to === readerId ? "to" : null;
  const money = moneyIn(group.currency);
  // The balances are the same whoever reads them. Only "you" needs a name to have been chosen.
  const standing = groupStanding({ ...group, you: readerId ?? group.people[0]?.id ?? "" });
  const { balance, cost: yourCost } = standing.you;
  const settling = standing.toSettle.length > 0;

  // Choosing takes away the button that was pressed, so a screen reader goes to what replaced it.
  const introRef = useRef<TextRef>(null);
  const pickRef = useRef<TextRef>(null);
  const shownFor = useRef(readerId);
  useEffect(() => {
    if (shownFor.current !== readerId) {
      shownFor.current = readerId;
      focusScreenReader((readerId === null ? pickRef : introRef).current);
    }
  }, [readerId]);

  const costRow = (cost: SharedSplitGroupResponse["costs"][number], i: number) => {
    const part = cost.parts.find((p) => p.personId === readerId);
    return (
      <SplitRow
        key={cost.id}
        label={cost.what}
        detail={[
          formatDate(cost.date),
          paidByLine(name(cost.paidBy), cost.paidBy === readerId),
          ...(cost.original
            ? [originalLine(moneyIn(cost.original.currency)(cost.original.amount))]
            : []),
        ].join(", ")}
        figure={money(cost.amount)}
        figureDetail={reader ? (part ? yourPartLine(money(part.amount)) : NOT_IN_IT) : undefined}
        divided={i > 0}
        testID={`shared-cost-${cost.id}`}
      />
    );
  };

  return (
    <View style={styles.page}>
      <View style={styles.intro}>
        <Text accessibilityRole="header" textStyle="heading.lg">
          {group.name}
        </Text>
        <Text ref={introRef} color="secondary" testID="shared-group-intro">
          {reader ? lookingAsLine(splitPersonName(reader)) : COPY.intro}
        </Text>
        {reader ? (
          <Button
            label={COPY.pickAgain}
            variant="outline"
            size="sm"
            testID="shared-group-pick-again"
            onPress={() => onChoose(null)}
          />
        ) : null}
      </View>
      {reader ? (
        <HeroFigure
          label={
            balance === 0
              ? SPLIT_GROUP_PAGE.balance
              : balance > 0
                ? SPLIT_GROUP_PAGE.youAreOwed
                : SPLIT_GROUP_PAGE.youOwe
          }
          value={Math.abs(balance)}
          text={money(Math.abs(balance))}
          caption={yourCostLine(money(yourCost))}
          testID="shared-group-balance"
        />
      ) : (
        <View style={styles.section} testID="shared-group-who">
          <SectionHeader
            title={COPY.pickTitle}
            description={COPY.pickDescription}
            headingRef={pickRef}
            tile={{ name: "users", tone: "rose" }}
            testID="shared-group-who-header"
          />
          <View style={styles.names}>
            {group.people.map((person) =>
              person.name === null ? null : (
                <Button
                  key={person.id}
                  label={person.name}
                  variant="outline"
                  testID={`shared-group-pick-${person.id}`}
                  onPress={() => onChoose(person.id)}
                />
              ),
            )}
          </View>
        </View>
      )}
      {group.costs.length > 0 || group.payments.length > 0 ? (
        <View style={styles.section} testID="shared-group-settle">
          <SectionHeader
            title={settling ? SPLIT_GROUP_PAGE.settleTitle : SPLIT_GROUP_PAGE.allSettled}
            description={settling ? COPY.settleDescription : COPY.allSettledLine}
            tile={{ name: "hand-coins", tone: "rose" }}
            testID="shared-group-settle-header"
          />
          {settling ? (
            <Card padding="none">
              {standing.toSettle.map((pay, i) => (
                <SplitRow
                  key={`${pay.from}-${pay.to}`}
                  label={paysLine(name(pay.from), name(pay.to), youIn(pay))}
                  figure={money(pay.amount)}
                  divided={i > 0}
                  testID={`shared-settle-${pay.from}-${pay.to}`}
                />
              ))}
            </Card>
          ) : null}
        </View>
      ) : null}
      {offer}
      <View style={styles.section} testID="shared-group-costs">
        <SectionHeader
          title={SPLIT_GROUP_PAGE.costsTitle}
          description={group.costs.length > 0 ? groupTotalLine(money(standing.total)) : undefined}
          tile={{ name: "receipt", tone: "rose" }}
          testID="shared-group-costs-header"
        />
        {group.costs.length === 0 ? (
          <EmptyState title={SPLIT_GROUP_PAGE.noCostsTitle} description={COPY.noCostsDescription} />
        ) : (
          <Card padding="none">{group.costs.slice(0, NEWEST_COSTS).map(costRow)}</Card>
        )}
        {group.costs.length > NEWEST_COSTS ? (
          <CollapsibleDrawer
            label={SPLIT_PHONE.olderCosts}
            openLabel={SPLIT_PHONE.hideOlderCosts}
            testID="shared-group-older-costs"
          >
            <Card padding="none">{group.costs.slice(NEWEST_COSTS).map(costRow)}</Card>
          </CollapsibleDrawer>
        ) : null}
      </View>
      <View style={styles.section} testID="shared-group-people">
        <SectionHeader
          title={SPLIT_GROUP_PAGE.peopleTitle}
          tile={{ name: "users", tone: "rose" }}
          testID="shared-group-people-header"
        />
        <Card padding="none">
          {group.people.map((person, i) => {
            const you = person.id === readerId;
            const stands = standing.balances.find((b) => b.personId === person.id)?.balance ?? 0;
            const words = you
              ? { owed: BALANCE_WORDS.youOwed, owes: BALANCE_WORDS.youOwe }
              : BALANCE_WORDS;
            return (
              <SplitRow
                key={person.id}
                label={you ? SPLIT_GROUP_PAGE.you : splitPersonName(person)}
                detail={person.hasLeft ? SPLIT_GROUP_PAGE.left : undefined}
                figure={
                  stands === 0
                    ? SPLIT_GROUP_PAGE.settled
                    : `${stands > 0 ? words.owed : words.owes} ${money(Math.abs(stands))}`
                }
                divided={i > 0}
                testID={`shared-person-${person.id}`}
              />
            );
          })}
        </Card>
      </View>
      {group.payments.length > 0 ? (
        <View style={styles.section} testID="shared-group-payments">
          <SectionHeader
            title={SPLIT_GROUP_PAGE.paymentsTitle}
            tile={{ name: "hand-coins", tone: "rose" }}
            testID="shared-group-payments-header"
          />
          <Card padding="none">
            {group.payments.map((payment, i) => (
              <SplitRow
                key={payment.id}
                label={paidLine(name(payment.from), name(payment.to), youIn(payment))}
                detail={formatDate(payment.date)}
                figure={money(payment.amount)}
                divided={i > 0}
                testID={`shared-payment-${payment.id}`}
              />
            ))}
          </Card>
        </View>
      ) : null}
      <Button
        label={COPY.privacy}
        variant="link"
        accessibilityRole="link"
        testID="shared-group-privacy"
        onPress={onOpenPrivacy}
      />
    </View>
  );
}
