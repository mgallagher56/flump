import type { CreateSplitGroupRequest, SplitGroupSummaryDto } from "@flump/api-contract";
import {
  costCount,
  groupBalanceWord,
  moneyIn,
  peopleCount,
  SPLIT_COSTS_PAGE as COPY,
  SPLIT_PHONE,
} from "@flump/copy/splitCosts";
import { displayCurrency } from "@flump/format";
import * as Crypto from "expo-crypto";
import { useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { CollapsibleSection } from "../../components/CollapsibleSection/CollapsibleSection";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { Screen } from "../../components/Screen/Screen";
import type { ScreenHandle } from "../../components/Screen/Screen";
import { SectionHeader } from "../../components/SectionHeader/SectionHeader";
import { SheetModal } from "../../components/SheetModal/SheetModal";
import { Skeleton } from "../../components/Skeleton/Skeleton";
import { SplitNewGroupForm } from "../../components/SplitNewGroupForm/SplitNewGroupForm";
import { SplitRow } from "../../components/SplitRow/SplitRow";
import { Text } from "../../components/Text/Text";
import { OFFLINE_EDITS, rowNotes } from "../../copy/offline";
import { useOutboxContext, useOutboxState } from "../../data/OutboxProvider";
import { useProfile } from "../../data/profile";
import { useCreateSplitGroup, useSplitGroups } from "../../data/splitCosts";
import { readKeptCost } from "../../data/splitCostsKept";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Offline } from "../Offline/Offline";
import { createStyles } from "./SplitCosts.styles";

/** Under the stack header, which pads the top. */
const EDGES = ["right", "bottom", "left"] as const;

export interface SplitCostsProps {
  /**
   * The list as Flump last sent it, to open a group and add a cost there. A new group needs a
   * connection. With no list held, or on a phone that keeps nothing, it says there is none.
   */
  offline: boolean;
  onRetry: () => void;
  onSignOut: () => void;
  /** Opens one group (`flump://split-costs/<id>`), a new one included. */
  onOpenGroup: (id: string) => void;
  /** Opens the group last opened by a share link, while the phone holds one they have not joined. */
  onOpenShared?: () => void;
}

/**
 * The person's groups, with where they stand in each, as web's `/app/split-costs`. Groups where
 * everyone is at zero sit folded away under the rest. A failed read is a failure with Try again,
 * never an empty list.
 */
export function SplitCosts({
  offline,
  onRetry,
  onSignOut,
  onOpenGroup,
  onOpenShared,
}: SplitCostsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const query = useSplitGroups({ enabled: !offline });
  const [adding, setAdding] = useState(false);
  const { groups } = query;
  const keeps = useOutboxContext() !== null;
  const { edits } = useOutboxState();
  const skeleton = useDelayedLoading(groups === undefined && query.error === null && !offline);
  // An open form keeps what was typed until the connection is back.
  if (offline && !adding && !(keeps && groups)) {
    return <Offline onRetry={onRetry} onSignOut={onSignOut} />;
  }

  const newGroup = {
    label: COPY.newGroup,
    icon: "plus" as const,
    testID: "split-new-group",
    onPress: () => setAdding(true),
  };
  const row = (group: SplitGroupSummaryDto, i: number) => {
    const word = groupBalanceWord(group.yourBalance, group.costCount);
    const settled = group.yourBalance === 0;
    const waits = edits.some((edit) => !edit.check && readKeptCost(edit)?.group.id === group.id);
    return (
      <SplitRow
        key={group.id}
        label={group.name}
        detail={
          rowNotes([
            `${peopleCount(group.peopleCount)}, ${costCount(group.costCount)}`,
            waits ? OFFLINE_EDITS.notSent : null,
          ]) ?? undefined
        }
        figure={settled ? word : moneyIn(group.currency)(Math.abs(group.yourBalance))}
        figureDetail={settled ? undefined : word}
        divided={i > 0}
        onPress={() => onOpenGroup(group.id)}
        accessibilityHint={SPLIT_PHONE.openGroup}
        testID={`split-group-${group.id}`}
      />
    );
  };
  const open = groups?.filter((g) => !g.allSettled) ?? [];
  const settled = groups?.filter((g) => g.allSettled) ?? [];

  return (
    <Screen
      edges={EDGES}
      testID="split-costs"
      onRefresh={() => query.refetch()}
      refreshPaused={groups === undefined || offline}
    >
      <Text color="secondary">{COPY.description}</Text>
      {groups === undefined ? (
        query.error !== null ? (
          <ErrorState
            heading={SPLIT_PHONE.groupsErrorTitle}
            body={SPLIT_PHONE.loadErrorBody}
            testID="split-costs-error"
            retryTestID="split-costs-retry"
            onRetry={() => void query.refetch()}
          />
        ) : skeleton ? (
          <Skeleton label={SPLIT_PHONE.loadingGroups} testID="split-costs-loading" />
        ) : null
      ) : groups.length === 0 ? (
        <EmptyState
          title={COPY.emptyTitle}
          description={COPY.emptyDescription}
          actions={offline ? [] : [newGroup]}
          testID="split-costs-empty"
        />
      ) : (
        <View style={styles.section}>
          {offline ? null : <Button {...newGroup} />}
          <SectionHeader
            title={COPY.openGroups}
            description={open.length === 0 ? COPY.allGroupsSettled : undefined}
            testID="split-open-groups"
          />
          {open.length > 0 ? <Card padding="none">{open.map(row)}</Card> : null}
          {settled.length > 0 ? (
            <CollapsibleSection title={COPY.settledGroups} testID="split-settled-groups">
              <Card padding="none">{settled.map(row)}</Card>
            </CollapsibleSection>
          ) : null}
        </View>
      )}
      {onOpenShared && !offline ? (
        <Button
          label={SPLIT_PHONE.openShared}
          variant="secondary"
          testID="split-open-shared"
          onPress={onOpenShared}
        />
      ) : null}
      <NewGroupSheet
        open={adding}
        offline={offline}
        onClose={() => setAdding(false)}
        onCreated={(id) => {
          setAdding(false);
          onOpenGroup(id);
        }}
      />
    </Screen>
  );
}

function NewGroupSheet({
  open,
  offline,
  onClose,
  onCreated,
}: {
  open: boolean;
  offline: boolean;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const profile = useProfile();
  const { system, chosen } = useMotionPreference();
  const create = useCreateSplitGroup();
  const scroll = useRef<ScreenHandle>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One save at a time, also between a press and the next render.
  const sending = useRef(false);
  const close = () => {
    setError(null);
    onClose();
  };

  const send = async (group: CreateSplitGroupRequest) => {
    if (sending.current) {
      return;
    }
    sending.current = true;
    setSaving(true);
    setError(null);
    const outcome = await create(group);
    sending.current = false;
    setSaving(false);
    if (outcome.status === "saved") {
      onCreated(group.id);
      return;
    }
    setError(outcome.status === "refused" ? outcome.line : SPLIT_PHONE.saveFailed);
    scroll.current?.scrollToTop();
  };

  return (
    <SheetModal
      visible={open}
      animationType={system || chosen ? "none" : "slide"}
      presentationStyle="pageSheet"
      onRequestClose={saving ? undefined : close}
    >
      {open ? (
        <Screen testID="split-new-group-sheet" keyboardAware sheet ref={scroll}>
          <SplitNewGroupForm
            currency={profile.data?.currency ?? displayCurrency()}
            yourName={profile.data?.firstName ?? ""}
            makeId={Crypto.randomUUID}
            saving={saving}
            offline={offline}
            error={error}
            onCreate={(group) => void send(group)}
            onInvalid={() => scroll.current?.scrollToTop()}
            onCancel={close}
          />
        </Screen>
      ) : null}
    </SheetModal>
  );
}
