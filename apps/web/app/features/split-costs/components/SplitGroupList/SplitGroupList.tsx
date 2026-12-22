import type { CreateSplitGroupRequest, SplitGroupSummaryDto } from "@flump/api-contract";
import {
  costCount,
  peopleCount,
  SPLIT_COSTS_PAGE as COPY,
  SPLIT_GROUP_PAGE,
} from "@flump/copy/splitCosts";
import { Plus, Users } from "@flump/icons/web";
import {
  Button,
  Card,
  CollapsibleSection,
  DataList,
  dataListRowLink,
  EmptyState,
  Icon,
  PageBody,
  PageHeader,
  PageSection,
} from "@repo/ui";
import type { DataListItem, PageAction } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import { useState } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import { SPLIT_COSTS_ROUTE } from "../../splitCosts";
import type { SaveState } from "../../splitCosts";
import { NewGroupDialog } from "../NewGroupDialog/NewGroupDialog";
import { groupLink } from "./SplitGroupList.styles";

export interface SplitGroupListProps {
  /** Last used first. */
  groups: ReadonlyArray<SplitGroupSummaryDto>;
  /** What a new group starts with: the person's own currency and first name. */
  currency: string;
  yourName: string;
  state: SaveState;
  onCreate: (group: CreateSplitGroupRequest) => void;
}

const balanceWord = (balance: number, costs: number): string => {
  if (costs === 0) {
    return SPLIT_GROUP_PAGE.noCostsTitle;
  }
  if (balance === 0) {
    return SPLIT_GROUP_PAGE.settled;
  }
  return balance > 0 ? SPLIT_GROUP_PAGE.youAreOwed : SPLIT_GROUP_PAGE.youOwe;
};

const rowOf = (group: SplitGroupSummaryDto): DataListItem => ({
  id: group.id,
  label: (
    <Link
      data-focus-managed=""
      className={cx(groupLink(), dataListRowLink())}
      to={`${SPLIT_COSTS_ROUTE}/${group.id}`}
    >
      {group.name}
    </Link>
  ),
  secondary: `${peopleCount(group.peopleCount)}, ${costCount(group.costCount)}`,
  ...(group.yourBalance === 0
    ? { valueDisplay: balanceWord(0, group.costCount) }
    : {
        value: Math.abs(group.yourBalance),
        valueProps: { currency: group.currency, fractionDigits: 2 as const },
        valueSecondary: balanceWord(group.yourBalance, group.costCount),
      }),
});

const NOUN = { one: "group", other: "groups" };

/** `/app/split-costs`: the person's groups, with where they stand in each. */
export const SplitGroupList: FC<SplitGroupListProps> = ({ groups, state, onCreate, ...form }) => {
  const [adding, setAdding] = useState(false);
  // A line from an earlier try goes when its form closes.
  const [sent, setSent] = useState(false);
  const startGroup = () => {
    setSent(false);
    setAdding(true);
  };
  const open = groups.filter((g) => !g.allSettled);
  const settled = groups.filter((g) => g.allSettled);
  const pageActions: ReadonlyArray<PageAction> = [
    { id: "split-new", label: COPY.newGroup, icon: Plus, onSelect: startGroup },
  ];

  return (
    <PageBody>
      <PageHeader
        description={COPY.description}
        pageActions={groups.length > 0 ? pageActions : undefined}
        title={COPY.title}
      />
      {groups.length === 0 ? (
        <EmptyState
          action={
            <Button onClick={startGroup}>
              <Icon icon={Plus} size="sm" />
              {COPY.newGroup}
            </Button>
          }
          description={COPY.emptyDescription}
          headingLevel="h2"
          icon={<Icon icon={Users} size="lg" />}
          title={COPY.emptyTitle}
          tone="card"
        />
      ) : null}
      {open.length > 0 || settled.length > 0 ? (
        <PageSection
          description={open.length === 0 ? COPY.allGroupsSettled : undefined}
          domain="pay"
          icon={Users}
          id="split-open-groups"
          pageActions={pageActions}
          title={COPY.openGroups}
        >
          {open.length > 0 ? (
            <Card grain="standard">
              <DataList interactive items={open.map(rowOf)} label={COPY.openGroups} noun={NOUN} />
            </Card>
          ) : null}
        </PageSection>
      ) : null}
      {settled.length > 0 ? (
        <CollapsibleSection
          domain="pay"
          icon={Users}
          id="split-settled-groups"
          persistKey="split-costs.settled"
          summary={`${settled.length} ${settled.length === 1 ? NOUN.one : NOUN.other}`}
          title={COPY.settledGroups}
        >
          <Card grain="standard">
            <DataList
              interactive
              items={settled.map(rowOf)}
              label={COPY.settledGroups}
              noun={NOUN}
            />
          </Card>
        </CollapsibleSection>
      ) : null}
      <NewGroupDialog
        {...form}
        open={adding}
        state={sent ? state : { ...state, error: null }}
        onCancel={() => setAdding(false)}
        onCreate={(group) => {
          setSent(true);
          onCreate(group);
        }}
      />
    </PageBody>
  );
};
