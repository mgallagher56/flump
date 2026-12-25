import type { PlanDto } from "@flump/api-contract";
import { TRY_PLUS_NOTE } from "@flump/copy/plan";
import {
  PLAN_A_CHANGE,
  PLAN_FORM,
  PLAN_NEXT_YEAR_FORM,
  PLAN_STARTER_DETAIL,
  PLAN_STARTER_NAME,
  PLAN_USE,
} from "@flump/copy/planAChange";
import { planFormWords, tryResultWords } from "@flump/copy/thingsToTry";
import {
  emptyNextYearDraft,
  emptyPlanDraft,
  emptyTryDraft,
  MAX_PLAN_CHANGES,
  newPayEstimate,
  nextYearTotals,
  planStartersFor,
  hasEarlierLineChange,
  planChangeUse,
  planDraftOf,
  planDraftOnSaved,
  planHasRoomFor,
  planPay,
  tryResult,
} from "@flump/finance-engine/plans";
import type {
  PlanChange,
  PlanChangeStatus,
  PlanStarterDraft,
  PlanTry,
} from "@flump/finance-engine/plans";
import * as Crypto from "expo-crypto";
import { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, View } from "react-native";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { ListRow } from "../../components/ListRow/ListRow";
import { PlanChangeForm } from "../../components/PlanChangeForm/PlanChangeForm";
import { PlanChangeRow } from "../../components/PlanChangeRow/PlanChangeRow";
import type { PlanChangeRowProps } from "../../components/PlanChangeRow/PlanChangeRow";
import { PlanComparison } from "../../components/PlanComparison/PlanComparison";
import { PlanNameForm } from "../../components/PlanNameForm/PlanNameForm";
import { Screen } from "../../components/Screen/Screen";
import type { ScreenHandle } from "../../components/Screen/Screen";
import { SheetModal } from "../../components/SheetModal/SheetModal";
import { SimulatorSplitLayout } from "../../components/SimulatorSplitLayout/SimulatorSplitLayout";
import { Text } from "../../components/Text/Text";
import type { TextRef } from "../../components/Text/Text";
import { Toast } from "../../components/Toast/Toast";
import { useSettledAnnouncement } from "../../components/ToolOutcome/ToolOutcome";
import { PLANS_PHONE } from "../../copy/plans";
import { useFeatures } from "../../data/features";
import { focusScreenReader } from "../../device/focusScreenReader";
import { categoryChoices } from "../../features/budget/budgetModel";
import { useFigureWords } from "../../features/budget/plans/figureWords";
import { planEntryValues, savedBudgetLines } from "../../features/budget/plans/planBudgetForm";
import {
  draftChanges,
  draftChangesSoFar,
  planLineChoices,
  withSentLines,
} from "../../features/budget/plans/planDrafts";
import { planSaveProblem } from "../../features/budget/plans/planSaveProblem";
import { usePlanDraft } from "../../features/budget/plans/usePlanDraft";
import {
  hasNoBudget,
  usePlanFacts,
  usePlanWorkings,
} from "../../features/budget/plans/usePlanWorkings";
import type { ReadyBudget } from "../../features/budget/plans/usePlanWorkings";
import { usePlusAnswer } from "../../features/budget/plans/usePlusAnswer";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { PlanPage } from "../PlanAChange/PlanPage";
import type { PlanPageProps } from "../PlanAChange/PlanPage";
import { createStyles } from "./PlanEditor.styles";
import { planResultSaid } from "./planResultSaid";
import { PlanUseSheet } from "./PlanUseSheet";
import type { UsedChange } from "./PlanUseSheet";

interface PlanEditorLinks {
  onOpenIncome: () => void;
  onOpenMortgage: () => void;
  onOpenAccount: (id: string) => void;
  onOpenBudget: () => void;
  onOpenRetirement: () => void;
  onOpenChildcare: () => void;
}

export interface PlanEditorProps extends PlanPageProps, PlanEditorLinks {
  id: string | null;
  tryOption?: PlanTry | null;
  asksNextYear?: boolean;
  onOpenPlans: () => void;
  onUnsaved: (unsaved: boolean) => void;
}

export function PlanEditor({
  id,
  tryOption = null,
  asksNextYear = false,
  onOpenPlans,
  onUnsaved,
  onOpenIncome,
  onOpenMortgage,
  onOpenAccount,
  onOpenRetirement,
  onOpenChildcare,
  ...page
}: PlanEditorProps) {
  const screen = useRef<ScreenHandle>(null);
  const [opened, setOpened] = useState<PlanDto | null>(null);
  const plus = usePlusAnswer(tryOption !== null && !page.offline);
  return (
    <PlanPage {...page} needsPlans={id !== null} screenRef={screen} testID="plan-editor">
      {(budget, plans) => {
        const plan = opened ?? plans?.find((one) => one.id === id) ?? null;
        if (id !== null && plan === null) {
          return (
            <EmptyState
              title={PLANS_PHONE.gone}
              description={PLANS_PHONE.goneDetail}
              actions={[
                { label: PLAN_A_CHANGE.back, onPress: onOpenPlans, testID: "plan-gone-back" },
              ]}
              testID="plan-gone"
            />
          );
        }
        return hasNoBudget(budget) || plus === "waiting" ? null : (
          <Editor
            opened={plan}
            tryOption={tryOption}
            asksNextYear={asksNextYear}
            needsPlus={plus === "needed"}
            onOpened={setOpened}
            plans={plans}
            budget={budget}
            offline={page.offline}
            onUnsaved={onUnsaved}
            onTop={() => screen.current?.scrollToTop()}
            links={{
              onOpenIncome,
              onOpenMortgage,
              onOpenAccount,
              onOpenRetirement,
              onOpenChildcare,
              onOpenBudget: page.onOpenBudget,
            }}
          />
        );
      }}
    </PlanPage>
  );
}

type ElsewhereLink = keyof typeof PLAN_USE.elsewhere;

type Step =
  | { kind: "pick" }
  | {
      kind: "form";
      draft: PlanStarterDraft;
      started: PlanStarterDraft;
      editing: PlanChange | null;
    };

function withStep(
  changes: ReadonlyArray<PlanChange>,
  made: ReadonlyArray<PlanChange> | null,
  editing: PlanChange | null,
): Array<PlanChange> {
  if (!made) {
    return [...changes];
  }
  return editing
    ? changes.flatMap((change) => (change.id === editing.id ? made : [change]))
    : [...changes, ...made];
}

function previewIds() {
  let count = 0;
  return () => {
    count += 1;
    return `preview-${count}`;
  };
}

function Editor({
  opened,
  tryOption,
  asksNextYear,
  needsPlus,
  onOpened,
  plans,
  budget,
  offline,
  onUnsaved,
  onTop,
  links,
}: {
  opened: PlanDto | null;
  tryOption: PlanTry | null;
  asksNextYear: boolean;
  needsPlus: boolean;
  onOpened: (plan: PlanDto) => void;
  plans: ReadonlyArray<PlanDto> | undefined;
  budget: ReadyBudget;
  offline: boolean;
  onUnsaved: (unsaved: boolean) => void;
  onTop: () => void;
  links: PlanEditorLinks;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const plan = usePlanDraft(opened, plans);
  const facts = usePlanFacts(budget);
  const sentFacts = useMemo(() => withSentLines(facts), [facts]);
  const lines = useMemo(
    () => planLineChoices(facts, budget.rows.accounts ?? []),
    [facts, budget.rows.accounts],
  );
  const changesHeading = useRef<TextRef>(null);
  const [typedStep, setStep] = useState<Step | null>(() => {
    const draft = tryOption === null || needsPlus ? null : emptyTryDraft(tryOption);
    return draft && { kind: "form", draft, started: draft, editing: null };
  });
  const [noRoom, setNoRoom] = useState(false);
  const [naming, setNaming] = useState(false);
  const [using, setUsing] = useState<UsedChange | null>(null);
  const [done, setDone] = useState<{ message: string; count: number } | null>(null);
  const { thisMonth } = facts;
  const { profile, today } = budget.rows;
  const pay = useMemo(() => planPay(profile, today), [profile, today]);
  const step = useMemo<Step | null>(
    () =>
      typedStep?.kind === "form"
        ? {
            ...typedStep,
            draft: planDraftOnSaved(typedStep.draft, pay, sentFacts.lines),
            started: planDraftOnSaved(typedStep.started, pay, sentFacts.lines),
          }
        : typedStep,
    [typedStep, pay, sentFacts.lines],
  );
  const features = useFeatures({ enabled: !offline });
  const canSetBills = features?.includes("yearlyBills") === true;
  const offersLowerPay = features?.includes("retirementLowerPay") === true;
  const offersNextYear = features?.includes("nextYearPlan") === true;
  const nextYearStep = (): Step => {
    const draft = emptyNextYearDraft(sentFacts, profile?.yearStartMonth ?? null, plan.changes);
    return { kind: "form", draft, started: draft, editing: null };
  };
  const [waitsForNextYear, setWaitsForNextYear] = useState(asksNextYear);
  if (waitsForNextYear && features) {
    setWaitsForNextYear(false);
    if (offersNextYear && typedStep === null) {
      setStep(nextYearStep());
    }
  }
  const budgetLines = useMemo(() => savedBudgetLines(budget.saved), [budget.saved]);

  const shown = useMemo(() => {
    if (step?.kind !== "form") {
      return plan.changes;
    }
    const { draft, editing } = step;
    return withStep(
      plan.changes,
      draftChangesSoFar(draft, { thisMonth, editing }, previewIds()),
      editing,
    );
  }, [plan.changes, step, thisMonth]);
  const workings = usePlanWorkings(budget, facts, shown);

  const tryWords =
    step?.kind === "form" && step.draft.starter === "tryOne" && shown.length > plan.changes.length
      ? tryResultWords(tryResult(step.draft.option, workings.comparison.periods[0]))
      : [];

  const nextYear =
    step?.kind === "form" && step.draft.starter === "nextYear"
      ? nextYearTotals(facts, shown, step.draft.year)
      : null;

  const words = useFigureWords();
  const payEstimate =
    step?.kind === "form" && step.draft.starter === "newPay"
      ? newPayEstimate(pay, step.draft)
      : null;
  const takeHome = payEstimate && {
    now: payEstimate.now.monthlyParts.takeHome,
    next: payEstimate.next.monthlyParts.takeHome,
  };
  const withPlan = shown.length > 0 ? workings.comparison.periods[0].sides?.withPlan : undefined;
  useSettledAnnouncement(
    planResultSaid({ takeHome, tryWords, withPlan, words }),
    [
      ...(takeHome ? [`pay ${takeHome.now} ${takeHome.next}`] : []),
      ...(withPlan === undefined
        ? []
        : [`left ${withPlan?.leftOver}`, `aside ${withPlan?.setAside}`]),
    ].join("\n"),
  );

  const typing =
    step?.kind === "form" && JSON.stringify(step.draft) !== JSON.stringify(step.started);
  const unsaved = plan.unsaved || typing;
  useEffect(() => {
    onUnsaved(unsaved);
  }, [onUnsaved, unsaved]);
  useEffect(() => () => onUnsaved(false), [onUnsaved]);

  useEffect(() => {
    if (opened) {
      onOpened(opened);
    }
  }, [onOpened, opened]);

  const say = (message: string) => {
    setDone((was) => ({ message, count: (was?.count ?? 0) + 1 }));
    onTop();
  };
  const goTo = (next: Step | null, title: string) => {
    setWaitsForNextYear(false);
    setStep(next);
    setNoRoom(false);
    setDone(null);
    onTop();
    AccessibilityInfo.announceForAccessibility(title);
  };
  const openForm = (draft: PlanStarterDraft, editing: PlanChange | null) =>
    goTo({ kind: "form", draft, started: draft, editing }, planFormWords(draft).name);
  const closeStep = () => goTo(null, PLAN_A_CHANGE.changes);
  const submit = () => {
    if (step?.kind !== "form") {
      return;
    }
    const finished = draftChanges(
      step.draft,
      { thisMonth, editing: step.editing },
      Crypto.randomUUID,
    );
    if (!finished) {
      return;
    }
    if (!step.editing && !planHasRoomFor(plan.changes, finished)) {
      setNoRoom(true);
      return;
    }
    plan.change(withStep(plan.changes, finished, step.editing));
    closeStep();
  };
  const save = async (name: string) => {
    if (await plan.save(name)) {
      setNaming(false);
      say(PLAN_A_CHANGE.saved);
    }
  };
  const closeNaming = () => {
    setNaming(false);
    plan.clearProblem();
  };
  const { system, chosen } = useMotionPreference();
  const failed = plan.problem && planSaveProblem(plan.problem);
  const atLimit =
    plan.problem === "atLimit" ? PLAN_A_CHANGE.atLimit(Math.max(plans?.length ?? 0, 1)) : null;

  const budgetLink = { label: PLAN_A_CHANGE.goToBudget, onPress: links.onOpenBudget };
  const waysToUse = (
    change: PlanChange,
    status: PlanChangeStatus | undefined,
  ): Pick<PlanChangeRowProps, "note" | "link" | "onUse"> => {
    const use = planChangeUse(change, budgetLines, canSetBills);
    if (use.kind === "gone" || status === "lineGone") {
      return { note: PLAN_USE.gone, link: budgetLink };
    }
    if (status === "outside") {
      return { note: PLAN_USE.outside };
    }
    if (use.kind === "remove" || use.kind === "newTiming") {
      return { note: PLAN_USE[use.kind], link: budgetLink };
    }
    if (use.kind === "elsewhere") {
      const onPress = placeOf(use.link, change);
      return {
        note: PLAN_USE.elsewhere[use.link],
        link: { label: PLAN_USE.goTo[use.link], onPress },
      };
    }
    if (!plan.base || !plan.isSaved(change)) {
      return { note: PLAN_USE.saveFirst };
    }
    const fromPlan = { planId: plan.base.id, changeId: change.id };
    if (hasEarlierLineChange(change, plan.changes)) {
      return { note: PLAN_USE.earlierFirst };
    }
    const row = use.kind === "edit" ? budget.saved.get(use.entryId) : undefined;
    const values = planEntryValues(use, row, budget.partnerMode);
    return values
      ? {
          onUse: () => {
            setDone(null);
            setUsing({ changeId: change.id, use, values, fromPlan });
          },
        }
      : {};
  };
  const placeOf = (link: ElsewhereLink, change: PlanChange): (() => void) => {
    if (link === "take_home") {
      return links.onOpenIncome;
    }
    if (link === "housing") {
      return budget.housingStatus === "mortgage" ? links.onOpenMortgage : links.onOpenBudget;
    }
    const entryId = change.kind === "add" ? undefined : change.line.entryId;
    const account = entryId === undefined ? null : budget.saved.get(entryId)?.linkAccountId;
    return account ? () => links.onOpenAccount(account) : links.onOpenBudget;
  };

  const controls =
    step?.kind === "pick" ? (
      <View style={styles.section} testID="plan-starters">
        <Text accessibilityRole="header" textStyle="heading.md">
          {PLAN_FORM.whatChanges}
        </Text>
        <Card padding="none">
          {offersNextYear ? (
            <ListRow
              label={PLAN_NEXT_YEAR_FORM.name}
              details={[PLAN_NEXT_YEAR_FORM.detail]}
              accessibilityRole="button"
              testID="plan-starter-nextYear"
              onPress={() => goTo(nextYearStep(), PLAN_NEXT_YEAR_FORM.name)}
            />
          ) : null}
          {planStartersFor(pay).map((starter) => (
            <ListRow
              key={starter}
              label={PLAN_STARTER_NAME[starter]}
              details={[PLAN_STARTER_DETAIL[starter]]}
              accessibilityRole="button"
              testID={`plan-starter-${starter}`}
              onPress={() => openForm(emptyPlanDraft(starter, pay), null)}
            />
          ))}
        </Card>
        <Button
          label={PLAN_FORM.cancel}
          variant="ghost"
          flush="wide"
          testID="plan-starters-cancel"
          onPress={closeStep}
        />
      </View>
    ) : step?.kind === "form" ? (
      <PlanChangeForm
        draft={step.draft}
        onChange={(draft) => {
          setNoRoom(false);
          setStep({ ...step, draft });
        }}
        lines={lines}
        categories={categoryChoices(budget.page.rowsEveryMonth, budget.customCategories)}
        thisMonth={thisMonth}
        pay={pay}
        hasNotice={shown.length > 0}
        tryWords={tryWords}
        nextYear={nextYear}
        onOpenRetirement={offersLowerPay ? links.onOpenRetirement : undefined}
        onOpenChildcare={links.onOpenChildcare}
        editing={step.editing}
        noRoom={noRoom}
        onSubmit={submit}
        onInvalid={onTop}
        onCancel={closeStep}
      />
    ) : (
      <View style={styles.section}>
        {needsPlus && plan.changes.length === 0 ? (
          <InlineAlert tone="info" haptic={false} message={TRY_PLUS_NOTE} testID="plan-try-plus" />
        ) : null}
        {done ? <Toast key={done.count} message={done.message} testID="plan-done" /> : null}
        <Text accessibilityRole="header" ref={changesHeading} textStyle="heading.md">
          {PLAN_A_CHANGE.changes}
        </Text>
        {plan.changes.length === 0 ? (
          <Text color="secondary" testID="plan-no-changes">
            {plan.base?.changes.length ? PLAN_A_CHANGE.needsChange : PLAN_A_CHANGE.noChanges}
          </Text>
        ) : (
          <Card padding="none">
            {plan.changes.map((change, i) => (
              <PlanChangeRow
                key={change.id}
                change={change}
                divided={i > 0}
                {...waysToUse(change, workings.comparison.status.get(change.id))}
                useDisabled={offline}
                onEdit={() => openForm(planDraftOf(change), change)}
                onRemove={() => {
                  setDone(null);
                  plan.change(plan.changes.filter((one) => one.id !== change.id));
                  focusScreenReader(changesHeading.current);
                }}
                testID={`plan-change-${change.id}`}
              />
            ))}
          </Card>
        )}
        <View style={styles.actions}>
          {plan.changes.length >= MAX_PLAN_CHANGES ? (
            <Text color="secondary" testID="plan-full">
              {PLAN_A_CHANGE.full}
            </Text>
          ) : (
            <Button
              label={plan.changes.length === 0 ? PLAN_A_CHANGE.addChange : PLAN_A_CHANGE.addAnother}
              variant="secondary"
              testID="plan-add"
              onPress={() => goTo({ kind: "pick" }, PLAN_FORM.whatChanges)}
            />
          )}
          {!naming && atLimit ? (
            <InlineAlert tone="info" haptic={false} message={atLimit} testID="plan-at-limit" />
          ) : null}
          {!naming && failed ? <InlineAlert message={failed} testID="plan-save-failed" /> : null}
          {plan.changes.length > 0 && (plan.unsaved || !plan.base) ? (
            <Button
              label={PLAN_A_CHANGE.save}
              disabled={offline}
              pending={plan.saving}
              testID="plan-save"
              onPress={() => {
                if (plan.base) {
                  void save(plan.base.name);
                } else {
                  plan.clearProblem();
                  setNaming(true);
                }
              }}
            />
          ) : null}
        </View>
      </View>
    );

  return (
    <>
      <Text accessibilityRole="header" textStyle="heading.lg" testID="plan-name">
        {plan.name || PLAN_A_CHANGE.newPlan}
      </Text>
      <SimulatorSplitLayout
        controls={controls}
        controlsSpan={4}
        results={
          shown.length > 0 ? (
            <PlanComparison
              comparison={workings.comparison}
              breathingRoom={workings.breathingRoom}
              stopsIncome={workings.stopsIncome}
              hasLinkedLines={workings.hasLinkedLines}
            />
          ) : null
        }
        testID="plan-split"
      />
      <SheetModal
        visible={naming}
        animationType={system || chosen ? "none" : "slide"}
        presentationStyle="pageSheet"
        onRequestClose={plan.saving ? undefined : closeNaming}
        testID="plan-naming"
      >
        {naming ? (
          <Screen sheet keyboardAware testID="plan-naming-sheet">
            <PlanNameForm
              title={PLAN_A_CHANGE.save}
              initialName={plan.name}
              saving={plan.saving}
              offline={offline}
              atLimit={atLimit}
              error={failed}
              onSave={(name) => void save(name)}
              onCancel={closeNaming}
            />
          </Screen>
        ) : null}
      </SheetModal>
      <PlanUseSheet
        used={using}
        budget={budget}
        canSetBills={canSetBills}
        offline={offline}
        onClose={() => setUsing(null)}
        onUsed={() => {
          if (using) {
            plan.takeOut(using.changeId);
          }
          setUsing(null);
          say(PLAN_USE.used);
        }}
      />
    </>
  );
}
