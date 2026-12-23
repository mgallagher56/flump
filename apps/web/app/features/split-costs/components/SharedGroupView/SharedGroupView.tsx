import type { SharedSplitGroupResponse } from "@flump/api-contract";
import {
  BALANCE_WORDS,
  groupTotalLine,
  guestJoinLine,
  lookingAsLine,
  moneyIn,
  NOT_IN_IT,
  originalLine,
  paidByLine,
  paidLine,
  paysLine,
  SPLIT_GROUP_PAGE,
  SPLIT_GUEST as COPY,
  splitPersonName as nameOf,
  yourCostLine,
  yourPartLine,
} from "@flump/copy/splitCosts";
import { groupStanding } from "@flump/finance-engine/split-costs";
import { HandCoins, Receipt, Users } from "@flump/icons/web";
import {
  Button,
  ButtonLink,
  Card,
  DataList,
  EmptyState,
  formatDate,
  Heading,
  HeroFigure,
  LiveRegion,
  Money,
  PageBody,
  PageHeader,
  PageSection,
} from "@repo/ui";
import { useEffect, useRef } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import { legalHref } from "~/utils/legalLinks";
import { SPLIT_JOIN_ROUTE, SPLIT_LINK_ROUTE } from "../../splitCosts";
import { figure, joinOffer, joinOfferText, madeWith, nameList } from "./SharedGroupView.styles";

export interface SharedGroupViewProps {
  group: SharedSplitGroupResponse;
  /** Which of the people the reader says they are, or null until they choose. */
  me: string | null;
  /** Whether the reader could join: the area is open to them, or to everyone and so is sign-up. */
  joinable: boolean;
  marketingUrl: string;
}

/** `/split`: a group for somebody who was sent its link. To look at only, so nothing here saves. */
export const SharedGroupView: FC<SharedGroupViewProps> = ({
  group,
  me,
  joinable,
  marketingUrl,
}) => {
  const byId = new Map(group.people.map((p) => [p.id, p]));
  const name = (id: string) => nameOf(byId.get(id));
  const reader = me === null ? undefined : byId.get(me);
  const youIn = (p: { from: string; to: string }) => {
    if (p.from === me) {
      return "from";
    }
    return p.to === me ? "to" : null;
  };
  // Choosing a name takes away the link that was pressed, and says who the page is now for.
  const shownFor = useRef(me);
  useEffect(() => {
    if (shownFor.current !== me) {
      shownFor.current = me;
      document.getElementById("main-content")?.focus({ preventScroll: true });
    }
  }, [me]);
  const money = moneyIn(group.currency);
  // The balances are the same whoever reads them. Only "you" needs a name to have been chosen.
  const standing = groupStanding({ ...group, you: me ?? group.people[0]?.id ?? "" });
  const { balance, cost } = standing.you;
  const heroLabel = balance > 0 ? SPLIT_GROUP_PAGE.youAreOwed : SPLIT_GROUP_PAGE.youOwe;
  const amount = (value: number) => (
    <Money currency={group.currency} fractionDigits={2} value={value} />
  );

  return (
    <PageBody>
      <LiveRegion
        visuallyHidden
        message={reader ? lookingAsLine(nameOf(reader)) : COPY.pickTitle}
        politeness="polite"
      />
      <PageHeader
        actions={
          reader ? (
            <Button asChild size="sm" variant="outline">
              <Link to={SPLIT_LINK_ROUTE}>{COPY.pickAgain}</Link>
            </Button>
          ) : undefined
        }
        description={reader ? lookingAsLine(nameOf(reader)) : COPY.intro}
        title={group.name}
      />
      {reader ? (
        <HeroFigure
          id="split-your-balance"
          label={balance === 0 ? SPLIT_GROUP_PAGE.balance : heroLabel}
          subline={yourCostLine(money(cost))}
          value={Math.abs(balance)}
          valueFormat={{ currency: group.currency, fractionDigits: 2 }}
        />
      ) : (
        <PageSection
          description={COPY.pickDescription}
          domain="pay"
          icon={Users}
          id="split-who"
          title={COPY.pickTitle}
        >
          <ul className={nameList()}>
            {group.people
              .filter((p) => p.name !== null)
              .map((p) => (
                <li key={p.id}>
                  <Button asChild variant="outline">
                    <Link to={`${SPLIT_LINK_ROUTE}?me=${p.id}`}>{p.name}</Link>
                  </Button>
                </li>
              ))}
          </ul>
        </PageSection>
      )}
      {group.costs.length > 0 || group.payments.length > 0 ? (
        <PageSection
          description={standing.toSettle.length > 0 ? COPY.settleDescription : COPY.allSettledLine}
          domain="pay"
          icon={HandCoins}
          id="split-settle"
          title={
            standing.toSettle.length > 0
              ? SPLIT_GROUP_PAGE.settleTitle
              : SPLIT_GROUP_PAGE.allSettled
          }
        >
          {standing.toSettle.length > 0 ? (
            <Card grain="standard">
              <DataList
                items={standing.toSettle.map((pay) => ({
                  id: `${pay.from}-${pay.to}`,
                  label: paysLine(name(pay.from), name(pay.to), youIn(pay)),
                  value: pay.amount,
                  valueProps: { currency: group.currency, fractionDigits: 2 },
                }))}
                label={SPLIT_GROUP_PAGE.settleTitle}
                noun={{ one: "payment", other: "payments" }}
              />
            </Card>
          ) : null}
        </PageSection>
      ) : null}
      <PageSection
        description={group.costs.length > 0 ? groupTotalLine(money(standing.total)) : undefined}
        domain="pay"
        icon={Receipt}
        id="split-costs"
        title={SPLIT_GROUP_PAGE.costsTitle}
      >
        {group.costs.length > 0 ? (
          <Card grain="standard">
            <DataList
              items={group.costs.map((c) => {
                const part = c.parts.find((p) => p.personId === me);
                return {
                  id: c.id,
                  label: c.what,
                  secondary: [
                    formatDate(c.date),
                    paidByLine(name(c.paidBy), c.paidBy === me),
                    ...(c.original
                      ? [originalLine(moneyIn(c.original.currency)(c.original.amount))]
                      : []),
                  ].join(", "),
                  value: c.amount,
                  valueProps: { currency: group.currency, fractionDigits: 2 },
                  valueSecondary: reader
                    ? part
                      ? yourPartLine(money(part.amount))
                      : NOT_IN_IT
                    : undefined,
                };
              })}
              label={SPLIT_GROUP_PAGE.costsTitle}
              noun={{ one: "cost", other: "costs" }}
            />
          </Card>
        ) : (
          <EmptyState
            description={COPY.noCostsDescription}
            headingLevel="h3"
            size="sm"
            title={SPLIT_GROUP_PAGE.noCostsTitle}
          />
        )}
      </PageSection>
      <PageSection domain="pay" icon={Users} id="split-people" title={SPLIT_GROUP_PAGE.peopleTitle}>
        <Card grain="standard">
          <DataList
            items={group.people.map((person) => {
              const you = person.id === me;
              const stands = standing.balances.find((b) => b.personId === person.id)?.balance ?? 0;
              const words = you
                ? { owed: BALANCE_WORDS.youOwed, owes: BALANCE_WORDS.youOwe }
                : BALANCE_WORDS;
              return {
                id: person.id,
                label: you ? SPLIT_GROUP_PAGE.you : nameOf(person),
                secondary: person.hasLeft ? SPLIT_GROUP_PAGE.left : undefined,
                valueDisplay:
                  stands === 0 ? (
                    SPLIT_GROUP_PAGE.settled
                  ) : (
                    <span className={figure()}>
                      {stands > 0 ? words.owed : words.owes} {amount(Math.abs(stands))}
                    </span>
                  ),
              };
            })}
            label={SPLIT_GROUP_PAGE.peopleTitle}
            noun={{ one: "person", other: "people" }}
          />
        </Card>
      </PageSection>
      {group.payments.length > 0 ? (
        <PageSection
          domain="pay"
          icon={HandCoins}
          id="split-payments"
          title={SPLIT_GROUP_PAGE.paymentsTitle}
        >
          <Card grain="standard">
            <DataList
              items={group.payments.map((payment) => ({
                id: payment.id,
                label: paidLine(name(payment.from), name(payment.to), youIn(payment)),
                secondary: formatDate(payment.date),
                value: payment.amount,
                valueProps: { currency: group.currency, fractionDigits: 2 },
              }))}
              label={SPLIT_GROUP_PAGE.paymentsTitle}
              noun={{ one: "payment", other: "payments" }}
            />
          </Card>
        </PageSection>
      ) : null}
      {joinable && reader ? (
        <Card className={joinOffer()} grain="standard" id="split-join">
          <Heading as="h2" size="md">
            {COPY.joinTitle}
          </Heading>
          <p className={joinOfferText()}>{guestJoinLine(nameOf(reader))}</p>
          <Button asChild>
            <Link to={`${SPLIT_JOIN_ROUTE}?me=${reader.id}`}>{COPY.joinButton}</Link>
          </Button>
        </Card>
      ) : null}
      <p className={madeWith()}>
        <ButtonLink href={marketingUrl} size="sm" variant="ghost">
          {COPY.madeWith}
        </ButtonLink>
        <ButtonLink
          href={`${legalHref("privacy", marketingUrl)}#expense-groups`}
          size="sm"
          variant="ghost"
        >
          {COPY.privacy}
        </ButtonLink>
      </p>
    </PageBody>
  );
};
