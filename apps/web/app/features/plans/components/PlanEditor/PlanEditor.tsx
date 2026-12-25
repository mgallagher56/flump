import type { PlanDto } from "@flump/api-contract";
import { LATE_PART } from "@flump/copy/latePart";
import {
  PLAN_A_CHANGE as COPY,
  PLAN_FORM,
  PLAN_LINE_WORDS,
  PLAN_RESULT,
  PLAN_USE,
} from "@flump/copy/planAChange";
import { budgetPageCategories, isBudgetEmpty } from "@flump/finance-engine";
import {
  emptyPlanDraft,
  emptyTryDraft,
  MAX_PLAN_CHANGES,
  planDraftOf,
  planDraftOnSaved,
  planFormChanges,
  planHasRoomFor,
  hasEarlierLineChange,
  tryResult,
} from "@flump/finance-engine/plans";
import type { PlanChange, PlanStarterDraft, PlanTry } from "@flump/finance-engine/plans";
import { Plus } from "@flump/icons/web";
import {
  Button,
  Card,
  Heading,
  Icon,
  InlineAlert,
  PageBody,
  PageHeader,
  SimulatorSplitLayout,
  useToast,
} from "@repo/ui";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import type { FC } from "react";
import { useBlocker, useNavigate } from "react-router";
import { BackLink } from "~/components/navigation/BackLink/BackLink";
import { LeaveBudgetStepsDialog } from "~/features/budget/components/LeaveBudgetStepsDialog/LeaveBudgetStepsDialog";
import { PlusPrompt } from "~/features/plus/components/PlusPrompt/PlusPrompt";
import { usePlusOn } from "~/features/plus/usePlusOn";
import { useLateComponent } from "~/hooks/useLateComponent";
import { usePlanSave } from "../../hooks/usePlanSave";
import type { PlanSaveAnswer } from "../../hooks/usePlanSave";
import { planBasisFrom, planOutcome, savedCategories } from "../../planBasis";
import type { PlanRows } from "../../planBasis";
import { planChangesOf, samePlanChanges } from "../../planDrafts";
import { NEW_PLAN, planPath, PLANS_ROUTE } from "../../plans";
import { planUseStep } from "../../planUse";
import { fetchedPlanChangeForm, fetchPlanChangeForm } from "../PlanChangeForm/planChangeFormFile";
import { PlanChangeList } from "../PlanChangeList/PlanChangeList";
import { PlanNameDialog } from "../PlanNameDialog/PlanNameDialog";
import { PlanNoBudget } from "../PlanNoBudget/PlanNoBudget";
import { PlanResult } from "../PlanResult/PlanResult";
import { PlanStarterPicker } from "../PlanStarterPicker/PlanStarterPicker";
import { planEditor } from "./PlanEditor.styles";

export interface PlanEditorProps {
  plan: PlanDto | null;
  planCount: number;
  rows: PlanRows;
  tryOption: PlanTry | null;
  hasPlus: boolean;
}

interface OpenForm {
  draft: PlanStarterDraft;
  opened: PlanStarterDraft;
  editing: PlanChange | null;
}

const withTypedChanges = (
  changes: ReadonlyArray<PlanChange>,
  typed: ReadonlyArray<PlanChange>,
  editing: string | null,
): Array<PlanChange> =>
  editing === null
    ? [...changes, ...typed]
    : changes.map((change) => typed.find(({ id }) => id === change.id) ?? change);

const CHANGES_HEADING = "plan-changes-heading";
const ADD_HEADING = "plan-add-heading";

export const PlanEditor: FC<PlanEditorProps> = ({ plan, planCount, rows, tryOption, hasPlus }) => {
  const classes = planEditor();
  const navigate = useNavigate();
  const { toast } = useToast();
  const basis = useMemo(() => planBasisFrom(rows), [rows]);
  const { facts } = basis;

  const [saved, setSaved] = useState(plan);
  const [changes, setChanges] = useState<Array<PlanChange>>(() =>
    plan ? planChangesOf(plan) : [],
  );
  const [form, setForm] = useState<OpenForm | null>(null);
  const [picking, setPicking] = useState(false);
  const [failedForm, setFailedForm] = useState<OpenForm | null>(null);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  const [unfinished, setUnfinished] = useState(false);
  const {
    Late: ChangeForm,
    open: openLateForm,
    isSlow,
  } = useLateComponent(fetchedPlanChangeForm, fetchPlanChangeForm);

  const draft = useMemo(
    () => form && planDraftOnSaved(form.draft, basis.pay, facts.lines),
    [form, basis.pay, facts.lines],
  );
  const typedChanges = useMemo(() => {
    if (form === null || draft === null) {
      return [];
    }
    let next = 0;
    return planFormChanges(draft, {
      thisMonth: facts.thisMonth,
      editing: form.editing,
      newId: () => `typed-${next++}`,
      words: PLAN_LINE_WORDS,
    });
  }, [form, draft, facts.thisMonth]);
  const editing = form?.editing?.id ?? null;
  const shown = useMemo(
    () => withTypedChanges(changes, typedChanges ?? [], editing),
    [changes, typedChanges, editing],
  );
  const outcome = useMemo(() => planOutcome(basis, shown), [basis, shown]);
  const hasRoom = editing !== null || planHasRoomFor(changes, typedChanges ?? []);

  const hasUnsaved =
    !samePlanChanges(changes, saved ? planChangesOf(saved) : []) ||
    (form !== null && form.draft !== form.opened);

  const lettingThrough = useRef(false);
  const goTo = (to: string, replace = false) => {
    lettingThrough.current = true;
    void navigate(to, { replace });
  };
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      !lettingThrough.current && hasUnsaved && currentLocation.pathname !== nextLocation.pathname,
  );
  if (blocker.state === "blocked" && leaveTo === null) {
    const { pathname, search, hash } = blocker.location;
    setUnfinished(false);
    setLeaveTo(`${pathname}${search}${hash}`);
  }
  useEffect(() => {
    if (blocker.state === "blocked") {
      blocker.reset();
    }
  }, [blocker]);
  useEffect(() => {
    if (!hasUnsaved) {
      return;
    }
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasUnsaved]);

  const onAnswer = (answer: PlanSaveAnswer) => {
    setNaming(false);
    if (!answer.success || !answer.plan) {
      setLeaveTo(null);
      if (answer.conflict) {
        setSaved(plan);
      }
      return;
    }
    toast(COPY.saved);
    if (leaveTo !== null) {
      goTo(leaveTo);
    } else if (saved === null) {
      goTo(planPath(answer.plan.id), true);
    }
    setSaved(answer.plan);
  };
  const { save, state } = usePlanSave(onAnswer);

  const savePlan = (next: Array<PlanChange>) => {
    if (state.saving) {
      return;
    }
    if (saved) {
      save({ intent: "save-plan", plan: saved, payload: { name: saved.name, changes: next } });
    } else {
      setNaming(true);
    }
  };

  const openWhenReady = (opening: OpenForm) =>
    openLateForm(
      () => {
        setPicking(false);
        setForm(opening);
      },
      () => setFailedForm(opening),
    );
  const openForm = (draft: PlanStarterDraft, editing: PlanChange | null) => {
    setFailedForm(null);
    openWhenReady({ draft, opened: draft, editing });
  };
  const needsPlus = usePlusOn() && tryOption !== null && !hasPlus;
  const openTried = useEffectEvent(() => {
    if (tryOption !== null && !needsPlus) {
      const draft = emptyTryDraft(tryOption);
      openWhenReady({ draft, opened: draft, editing: null });
    }
  });
  useEffect(() => openTried(), []);
  const closeForm = () => {
    setForm(null);
    setPicking(false);
    requestAnimationFrame(() => document.getElementById(CHANGES_HEADING)?.focus());
  };
  const finished = (): Array<PlanChange> | null =>
    form === null
      ? changes
      : typedChanges && hasRoom
        ? withTypedChanges(
            changes,
            typedChanges.map((change) =>
              editing === null ? { ...change, id: crypto.randomUUID() } : change,
            ),
            editing,
          )
        : null;
  const keepForm = () => {
    const next = finished();
    if (next) {
      setChanges(next);
      closeForm();
    }
  };
  const saveAndLeave = () => {
    const next = finished();
    if (next === null || next.length === 0) {
      setUnfinished(true);
      return;
    }
    setChanges(next);
    setForm(null);
    savePlan(next);
  };

  const isSaved = (change: PlanChange) =>
    saved !== null && planChangesOf(saved).some((other) => samePlanChanges([other], [change]));
  const stepFor = (change: PlanChange) => {
    const step = planUseStep(saved?.id ?? NEW_PLAN, change, rows);
    if (step.kind !== "budget") {
      return step;
    }
    const words = !isSaved(change)
      ? PLAN_USE.saveFirst
      : hasEarlierLineChange(change, changes)
        ? PLAN_USE.earlierFirst
        : null;
    return words === null ? step : { kind: "words" as const, words, link: null };
  };
  const lostEveryChange = changes.length === 0 && saved !== null && planChangesOf(saved).length > 0;
  const isEmpty = isBudgetEmpty(rows.budgetEntries);
  const isFull = changes.length >= MAX_PLAN_CHANGES;
  const showsPicker = form === null && !isFull && (picking || changes.length === 0);
  const categories = budgetPageCategories(
    savedCategories(rows.userProfile),
    rows.budgetEntries,
  ).filter((category) => category !== "income");

  const tried =
    draft?.starter === "tryOne" && typedChanges?.length
      ? tryResult(draft.option, outcome.comparison.periods[0])
      : null;

  const controls = (
    <div className={classes.controls}>
      {needsPlus && form === null && changes.length === 0 ? <PlusPrompt kind="tryOne" /> : null}
      <Card grain="standard" padding="md">
        <div className={classes.part}>
          <Heading as="h2" id={CHANGES_HEADING} size="sm" tabIndex={-1}>
            {COPY.changes}
          </Heading>
          {changes.length === 0 ? (
            <p className={classes.note}>{lostEveryChange ? COPY.needsChange : COPY.noChanges}</p>
          ) : (
            <PlanChangeList
              busy={form !== null}
              changes={changes}
              labelledBy={CHANGES_HEADING}
              status={outcome.comparison.status}
              stepOf={stepFor}
              onEdit={(change) => openForm(planDraftOf(change), change)}
              onRemove={(change) => {
                setChanges(changes.filter(({ id }) => id !== change.id));
                setFailedForm(null);
                document.getElementById(CHANGES_HEADING)?.focus();
              }}
            />
          )}
          {isFull ? <p className={classes.note}>{COPY.full}</p> : null}
          {form === null && !isFull && !showsPicker ? (
            <div>
              <Button
                data-testid="plan-add-change"
                id="plan-add-change"
                size="sm"
                type="button"
                variant="outline"
                onClick={() => {
                  setPicking(true);
                  requestAnimationFrame(() => document.getElementById(ADD_HEADING)?.focus());
                }}
              >
                <Icon icon={Plus} size="sm" stamp="small" />
                {COPY.addAnother}
              </Button>
            </div>
          ) : null}
        </div>
      </Card>
      {showsPicker ? (
        <Card grain="standard" padding="md">
          <div className={classes.part}>
            <Heading as="h2" id={ADD_HEADING} size="sm" tabIndex={-1}>
              {PLAN_FORM.whatChanges}
            </Heading>
            <PlanStarterPicker
              labelledBy={ADD_HEADING}
              onPick={(starter) => openForm(emptyPlanDraft(starter, basis.pay), null)}
            />
            {changes.length > 0 ? (
              <div>
                <Button size="sm" type="button" variant="ghost" onClick={closeForm}>
                  {PLAN_FORM.cancel}
                </Button>
              </div>
            ) : null}
          </div>
        </Card>
      ) : null}
      {isSlow ? <InlineAlert tone="info">{LATE_PART.opening}</InlineAlert> : null}
      {failedForm ? (
        <InlineAlert
          action={
            <Button
              size="sm"
              type="button"
              variant="outline"
              onClick={() => openForm(failedForm.draft, failedForm.editing)}
            >
              {LATE_PART.tryAgain}
            </Button>
          }
          tone="danger"
        >
          {LATE_PART.openFailed}
        </InlineAlert>
      ) : null}
      {form !== null && ChangeForm ? (
        <Card grain="standard" padding="md">
          <ChangeForm
            accounts={rows.accounts}
            categories={categories}
            draft={draft ?? form.draft}
            facts={facts}
            hasNotice={shown.length > 0}
            hasRoom={hasRoom}
            tried={tried}
            pay={basis.pay}
            key={`${form.opened.starter}-${editing ?? "new"}`}
            editing={form.editing}
            onCancel={closeForm}
            onDraft={(draft) => setForm({ ...form, draft })}
            onSubmit={keepForm}
          />
        </Card>
      ) : null}
      {form === null && changes.length > 0 ? (
        <div className={classes.save}>
          <Button
            data-testid="plan-save"
            id="plan-save"
            pending={state.saving && !naming}
            type="button"
            onClick={() => savePlan(changes)}
          >
            {COPY.save}
          </Button>
          {state.atLimit && !state.saving ? (
            <InlineAlert tone="info">{COPY.atLimit(planCount)}</InlineAlert>
          ) : null}
          {state.error ? <InlineAlert tone="danger">{state.error}</InlineAlert> : null}
        </div>
      ) : null}
    </div>
  );

  return (
    <PageBody>
      <BackLink to={PLANS_ROUTE}>{COPY.back}</BackLink>
      <PageHeader description={COPY.unchanged} title={saved?.name ?? COPY.newPlan} />
      {isEmpty ? (
        <PlanNoBudget />
      ) : (
        <SimulatorSplitLayout
          content={shown.length > 0 ? <PlanResult outcome={outcome} /> : null}
          controls={controls}
          controlsLabel={COPY.changes}
          contentLabel={PLAN_RESULT.bothSides}
        />
      )}
      {naming ? (
        <PlanNameDialog
          name={name}
          saving={state.saving}
          title={COPY.save}
          onCancel={() => {
            setNaming(false);
            setLeaveTo(null);
          }}
          onName={setName}
          onSave={(typed) => save({ intent: "create-plan", payload: { name: typed, changes } })}
        />
      ) : null}
      <LeaveBudgetStepsDialog
        failed={unfinished}
        open={leaveTo !== null && !naming}
        saving={state.saving}
        onDiscard={() => {
          if (leaveTo !== null) {
            goTo(leaveTo);
          }
        }}
        onSave={saveAndLeave}
        onStay={() => setLeaveTo(null)}
      />
    </PageBody>
  );
};
