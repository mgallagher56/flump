import type { PlanDto } from "@flump/api-contract";
import { PLAN_A_CHANGE, PLAN_FORM, planChangeWords } from "@flump/copy/planAChange";
import { MAX_PLAN_NAME_LENGTH } from "@flump/finance-engine/plans";
import { formatDate } from "@flump/format";
import * as Crypto from "expo-crypto";
import { useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { ConfirmDialog } from "../../components/ConfirmDialog/ConfirmDialog";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { ListRow } from "../../components/ListRow/ListRow";
import { NextFewYears } from "../../components/NextFewYears/NextFewYears";
import type { NextFewYearsProps, NextYearsPage } from "../../components/NextFewYears/NextFewYears";
import { PlanNameForm } from "../../components/PlanNameForm/PlanNameForm";
import { ProjectionNotice } from "../../components/ProjectionNotice/ProjectionNotice";
import { Screen } from "../../components/Screen/Screen";
import type { ScreenHandle } from "../../components/Screen/Screen";
import { SheetModal } from "../../components/SheetModal/SheetModal";
import { Text } from "../../components/Text/Text";
import { Toast } from "../../components/Toast/Toast";
import { PLANS_PHONE } from "../../copy/plans";
import { useSavedPlanWrites } from "../../data/savedPlans";
import type { SavePlanResult } from "../../data/savedPlans";
import { useFigureWords } from "../../features/budget/plans/figureWords";
import { planSaveProblem } from "../../features/budget/plans/planSaveProblem";
import { useNextYears } from "../../features/budget/plans/useNextYears";
import { hasNoBudget } from "../../features/budget/plans/usePlanWorkings";
import type { ReadyBudget } from "../../features/budget/plans/usePlanWorkings";
import { useAddKey } from "../../features/budget/useAddKey";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./PlanAChange.styles";
import { PlanPage } from "./PlanPage";
import type { PlanPageProps } from "./PlanPage";

export interface PlanAChangeProps extends PlanPageProps {
  onNewPlan: () => void;
  onOpenPlan: (id: string) => void;
  onOpenPage: (page: Exclude<NextYearsPage, "budget">) => void;
  onOpenPlus: () => void;
}

export function PlanAChange({
  onNewPlan,
  onOpenPlan,
  onOpenPage,
  onOpenPlus,
  ...page
}: PlanAChangeProps) {
  const screen = useRef<ScreenHandle>(null);
  return (
    <PlanPage {...page} needsPlans screenRef={screen} testID="plan-a-change">
      {(budget, plans = []) => (
        <>
          <Plans
            plans={plans}
            canStart={!hasNoBudget(budget)}
            offline={page.offline}
            onNewPlan={onNewPlan}
            onOpenPlan={onOpenPlan}
            onMessage={() => screen.current?.scrollToTop()}
          />
          <DatesAhead
            budget={budget}
            offline={page.offline}
            plans={plans}
            onOpenPage={(opened) =>
              opened === "budget" ? page.onOpenBudget() : onOpenPage(opened)
            }
            onOpenPlan={onOpenPlan}
            onOpenPlus={onOpenPlus}
          />
        </>
      )}
    </PlanPage>
  );
}

function DatesAhead({
  budget,
  offline,
  ...rest
}: Pick<NextFewYearsProps, "plans" | "onOpenPage" | "onOpenPlan" | "onOpenPlus"> & {
  budget: ReadyBudget;
  offline: boolean;
}) {
  const nextYears = useNextYears(budget, offline);
  return (
    <>
      <NextFewYears {...nextYears} {...rest} />
      {rest.plans.length > 0 || (nextYears.facts && !nextYears.needsPlus) ? (
        <ProjectionNotice testID="plans-notice" />
      ) : null}
    </>
  );
}

function Plans({
  plans,
  canStart,
  offline,
  onNewPlan,
  onOpenPlan,
  onMessage,
}: {
  plans: ReadonlyArray<PlanDto>;
  canStart: boolean;
  offline: boolean;
  onNewPlan: () => void;
  onOpenPlan: (id: string) => void;
  onMessage: () => void;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [managing, setManaging] = useState<PlanDto | null>(null);
  const [done, setDone] = useState<{ message: string; count: number } | null>(null);
  return (
    <View style={styles.base}>
      {done ? <Toast key={done.count} message={done.message} testID="plans-done" /> : null}
      {canStart ? (
        <Button
          label={PLAN_A_CHANGE.newPlan}
          style={styles.start}
          testID="plans-new"
          onPress={onNewPlan}
        />
      ) : null}
      <Text accessibilityRole="header" textStyle="heading.md">
        {PLAN_A_CHANGE.yourPlans}
      </Text>
      {plans.length === 0 ? (
        <Text color="secondary" testID="plans-none">
          {PLAN_A_CHANGE.noPlans}
        </Text>
      ) : (
        plans.map((plan) => (
          <PlanCard
            key={plan.id}
            plan={plan}
            onOpen={() => onOpenPlan(plan.id)}
            onManage={() => setManaging(plan)}
          />
        ))
      )}
      <ManageSheet
        plan={managing}
        savedPlans={plans.length}
        offline={offline}
        onClose={() => setManaging(null)}
        onDone={(message) => {
          setManaging(null);
          setDone((was) => ({ message, count: (was?.count ?? 0) + 1 }));
          onMessage();
        }}
      />
    </View>
  );
}

function PlanCard({
  plan,
  onOpen,
  onManage,
}: {
  plan: PlanDto;
  onOpen: () => void;
  onManage: () => void;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const words = useFigureWords();
  return (
    <Card style={styles.plan} testID={`plan-${plan.id}`}>
      <View style={styles.words}>
        <Text accessibilityRole="header" textStyle="heading.sm">
          {plan.name}
        </Text>
        {plan.changes.map((change) => (
          <Text key={change.id} tabular accessibilityLabel={words.spoken(planChangeWords(change))}>
            {words.shown(planChangeWords(change))}
          </Text>
        ))}
        <Text textStyle="body.sm" color="secondary" tabular>
          {PLAN_A_CHANGE.lastEdited(formatDate(plan.updatedAt))}
        </Text>
      </View>
      <View style={styles.actions}>
        <Button
          label={PLANS_PHONE.open}
          accessibilityLabel={PLANS_PHONE.openName(plan.name)}
          accessibilityRole="link"
          variant="secondary"
          size="sm"
          testID={`plan-${plan.id}-open`}
          onPress={onOpen}
        />
        <Button
          label={PLANS_PHONE.more}
          accessibilityLabel={PLANS_PHONE.moreFor(plan.name)}
          variant="ghost"
          size="sm"
          testID={`plan-${plan.id}-more`}
          onPress={onManage}
        />
      </View>
    </Card>
  );
}

type Naming = "rename" | "copy";

function ManageSheet({
  plan,
  savedPlans,
  offline,
  onClose,
  onDone,
}: {
  plan: PlanDto | null;
  savedPlans: number;
  offline: boolean;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { system, chosen } = useMotionPreference();
  const [naming, setNaming] = useState<Naming | null>(null);
  const [saving, setSaving] = useState(false);
  if (plan === null && naming !== null) {
    setNaming(null);
  }
  return (
    <SheetModal
      visible={plan !== null}
      animationType={system || chosen ? "none" : "slide"}
      presentationStyle="pageSheet"
      form={naming}
      onRequestClose={saving ? undefined : onClose}
      testID="plan-manage"
    >
      {plan ? (
        <Screen sheet keyboardAware testID="plan-manage-sheet">
          {naming ? (
            <NamePlan
              plan={plan}
              naming={naming}
              savedPlans={savedPlans}
              offline={offline}
              saving={saving}
              onSaving={setSaving}
              onCancel={() => setNaming(null)}
              onDone={onDone}
            />
          ) : (
            <Menu
              plan={plan}
              offline={offline}
              saving={saving}
              onSaving={setSaving}
              onName={setNaming}
              onClose={onClose}
              onDone={onDone}
            />
          )}
        </Screen>
      ) : null}
    </SheetModal>
  );
}

function Menu({
  plan,
  offline,
  saving,
  onSaving,
  onName,
  onClose,
  onDone,
}: {
  plan: PlanDto;
  offline: boolean;
  saving: boolean;
  onSaving: (saving: boolean) => void;
  onName: (naming: Naming) => void;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { remove } = useSavedPlanWrites();
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  const canSave = !offline && !saving;
  const confirm = async () => {
    setAsking(false);
    setFailed(false);
    onSaving(true);
    const result = await remove(plan.id);
    onSaving(false);
    if (result === "removed") {
      onDone(PLAN_A_CHANGE.deleted);
    } else {
      setFailed(true);
    }
  };
  return (
    <View style={styles.base}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {plan.name}
      </Text>
      {offline ? (
        <InlineAlert
          tone="info"
          haptic={false}
          message={PLAN_A_CHANGE.offline}
          testID="plan-manage-offline"
        />
      ) : failed ? (
        <InlineAlert message={PLANS_PHONE.deleteFailed} testID="plan-delete-failed" />
      ) : null}
      <Card padding="none">
        {plan.changes.length > 0 ? (
          <>
            <ListRow
              label={PLAN_A_CHANGE.rename}
              accessibilityRole="button"
              disabled={!canSave}
              testID="plan-rename"
              onPress={() => onName("rename")}
            />
            <ListRow
              label={PLAN_A_CHANGE.copy}
              accessibilityRole="button"
              disabled={!canSave}
              testID="plan-copy"
              onPress={() => onName("copy")}
            />
          </>
        ) : null}
        <ListRow
          label={PLAN_A_CHANGE.delete}
          tone="danger"
          accessibilityRole="button"
          disabled={offline}
          busy={saving}
          testID="plan-delete"
          onPress={() => setAsking(true)}
        />
      </Card>
      <Button
        label={PLAN_FORM.cancel}
        variant="ghost"
        flush="wide"
        disabled={saving}
        testID="plan-manage-cancel"
        onPress={onClose}
      />
      <ConfirmDialog
        visible={asking}
        title={PLAN_A_CHANGE.deleteQuestion(plan.name)}
        message={PLAN_A_CHANGE.deleteDetail}
        confirmLabel={PLAN_A_CHANGE.delete}
        onConfirm={() => void confirm()}
        onCancel={() => setAsking(false)}
      />
    </View>
  );
}

function NamePlan({
  plan,
  naming,
  savedPlans,
  offline,
  saving,
  onSaving,
  onCancel,
  onDone,
}: {
  plan: PlanDto;
  naming: Naming;
  savedPlans: number;
  offline: boolean;
  saving: boolean;
  onSaving: (saving: boolean) => void;
  onCancel: () => void;
  onDone: (message: string) => void;
}) {
  const writes = useSavedPlanWrites();
  const addKey = useAddKey(Crypto.randomUUID);
  const [current, setCurrent] = useState(plan);
  const [copied] = useState(() =>
    plan.changes.map((change) => ({ ...change, id: Crypto.randomUUID() })),
  );
  const [failure, setFailure] = useState<Exclude<SavePlanResult["result"], "saved"> | null>(null);
  const save = async (name: string) => {
    onSaving(true);
    setFailure(null);
    const copy = { name, changes: copied };
    const outcome =
      naming === "copy"
        ? await writes.create(copy, addKey(copy))
        : await writes.update(plan.id, { name, changes: current.changes }, current.updatedAt);
    onSaving(false);
    if (outcome.result === "saved") {
      onDone(PLAN_A_CHANGE.saved);
      return;
    }
    if (outcome.result === "conflict" && outcome.latest) {
      setCurrent(outcome.latest);
    }
    setFailure(outcome.result);
  };
  return (
    <PlanNameForm
      title={naming === "copy" ? PLAN_A_CHANGE.copy : PLAN_A_CHANGE.rename}
      initialName={
        naming === "copy"
          ? PLAN_A_CHANGE.copyName(plan.name).slice(0, MAX_PLAN_NAME_LENGTH)
          : plan.name
      }
      saving={saving}
      offline={offline}
      atLimit={failure === "atLimit" ? PLAN_A_CHANGE.atLimit(Math.max(savedPlans, 1)) : null}
      error={failure === "gone" ? PLANS_PHONE.gone : failure && planSaveProblem(failure)}
      onSave={(name) => void save(name)}
      onCancel={onCancel}
    />
  );
}
