import type { PlanDto, SavePlanRequest } from "@flump/api-contract";
import { PLAN_A_CHANGE as COPY, planChangeWords } from "@flump/copy/planAChange";
import { isBudgetEmpty } from "@flump/finance-engine";
import { MAX_PLAN_NAME_LENGTH } from "@flump/finance-engine/plan-change";
import type { NextYearsFacts } from "@flump/finance-engine/plans";
import { formatDate } from "@flump/format";
import { MoreHorizontal, Plus, SlidersHorizontal } from "@flump/icons/web";
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Heading,
  Icon,
  IconButton,
  InlineAlert,
  Menu,
  PageBody,
  PageHeader,
  PageSection,
  ProjectionNotice,
  useToast,
} from "@repo/ui";
import type { MenuEntry } from "@repo/ui";
import { useRef, useState } from "react";
import type { FC } from "react";
import { Link, useNavigate } from "react-router";
import { usePlusOn } from "~/features/plus/usePlusOn";
import { planSaveError, usePlanSave } from "../../hooks/usePlanSave";
import type { PlanSaveRequest } from "../../hooks/usePlanSave";
import type { PlanRows } from "../../planBasis";
import { planChangesOf } from "../../planDrafts";
import { NEW_PLAN_ROUTE, planPath } from "../../plans";
import { NextFewYears } from "../NextFewYears/NextFewYears";
import { PlanNameDialog } from "../PlanNameDialog/PlanNameDialog";
import { PlanNoBudget } from "../PlanNoBudget/PlanNoBudget";
import { planList } from "./PlanList.styles";

export interface PlanListProps {
  plans: ReadonlyArray<PlanDto>;
  rows: PlanRows;
  nextYears: NextYearsFacts;
  goalsFailed: boolean;
  hasPlus: boolean;
}

type Open = { kind: "rename" | "delete"; plan: PlanDto };
type Refusal = { atLimit: boolean; error: string | null };

const copyOf = ({ name, changes }: PlanDto): SavePlanRequest => ({
  name: COPY.copyName(name).slice(0, MAX_PLAN_NAME_LENGTH).trim(),
  changes: changes.map((change) => ({ ...change, id: crypto.randomUUID() })),
});

export const PlanList: FC<PlanListProps> = ({ plans, rows, nextYears, goalsFailed, hasPlus }) => {
  const classes = planList();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [open, setOpen] = useState<Open | null>(null);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const { save, state } = usePlanSave((answer) => {
    if (answer.success) {
      toast(open?.kind === "delete" ? COPY.deleted : COPY.saved);
      setOpen(null);
    } else {
      setRefusal({ atLimit: answer.atLimit === true, error: planSaveError(answer) });
    }
  });
  const show = (next: Open | null) => {
    setRefusal(null);
    setOpen(next);
  };
  const send = (request: PlanSaveRequest) => {
    setRefusal(null);
    save(request);
  };
  const lastCopy = useRef<{ of: PlanDto; payload: SavePlanRequest } | null>(null);
  const copy = (plan: PlanDto) => {
    if (lastCopy.current?.of !== plan) {
      lastCopy.current = { of: plan, payload: copyOf(plan) };
    }
    send({ intent: "create-plan", payload: lastCopy.current.payload });
  };
  const latest = (plan: PlanDto) => plans.find(({ id }) => id === plan.id) ?? plan;
  const needsPlus = usePlusOn() && !hasPlus;
  const isEmpty = isBudgetEmpty(rows.budgetEntries);
  const newPlan = () => void navigate(NEW_PLAN_ROUTE);

  const menuFor = (plan: PlanDto): Array<MenuEntry> => [
    ...(plan.changes.length === 0
      ? []
      : [
          {
            id: "rename",
            label: COPY.rename,
            onSelect: () => show({ kind: "rename", plan }),
          },
          {
            id: "copy",
            label: COPY.copy,
            onSelect: () => copy(plan),
          },
        ]),
    {
      id: "delete",
      label: COPY.delete,
      tone: "danger",
      onSelect: () => show({ kind: "delete", plan }),
    },
  ];

  const listRefusal = open === null ? refusal : null;
  return (
    <PageBody>
      <PageHeader
        description={COPY.intro}
        pageActions={
          isEmpty || plans.length === 0
            ? undefined
            : [{ id: "plan-new", label: COPY.newPlan, icon: Plus, onSelect: newPlan }]
        }
        title={COPY.title}
      />
      <p className={classes.unchanged}>{COPY.unchanged}</p>
      {isEmpty ? <PlanNoBudget /> : null}
      {!isEmpty && plans.length === 0 ? (
        <EmptyState
          action={
            <Button asChild>
              <Link to={NEW_PLAN_ROUTE}>
                <Icon icon={Plus} size="sm" />
                {COPY.newPlan}
              </Link>
            </Button>
          }
          headingLevel="h2"
          icon={<Icon icon={SlidersHorizontal} size="lg" />}
          id="plan-list-empty"
          title={COPY.noPlans}
          tone="card"
        />
      ) : null}
      {plans.length > 0 ? (
        <PageSection
          domain="budget"
          icon={SlidersHorizontal}
          id="plan-list"
          pageActions={
            isEmpty
              ? undefined
              : [{ id: "plan-new", label: COPY.newPlan, icon: Plus, onSelect: newPlan }]
          }
          title={COPY.yourPlans}
        >
          {listRefusal?.atLimit ? (
            <InlineAlert tone="info">{COPY.atLimit(plans.length)}</InlineAlert>
          ) : null}
          {listRefusal?.error ? <InlineAlert tone="danger">{listRefusal.error}</InlineAlert> : null}
          <ul aria-label={COPY.yourPlans} className={classes.list}>
            {plans.map((plan) => (
              <li key={plan.id}>
                <Card
                  className={classes.plan}
                  data-testid={`plan-${plan.id}`}
                  grain="standard"
                  id={`plan-${plan.id}`}
                >
                  <div className={classes.head}>
                    <Heading as="h3" size="sm">
                      <Link className={classes.link} to={planPath(plan.id)}>
                        {plan.name}
                      </Link>
                    </Heading>
                    <Menu
                      align="end"
                      aria-label={COPY.actionsFor(plan.name)}
                      items={menuFor(plan)}
                      trigger={
                        <IconButton label={COPY.actionsFor(plan.name)} size="sm">
                          <Icon icon={MoreHorizontal} size="sm" stamp="small" />
                        </IconButton>
                      }
                    />
                  </div>
                  {plan.changes.length === 0 ? null : (
                    <ul className={classes.changes}>
                      {planChangesOf(plan).map((change) => (
                        <li key={change.id}>{planChangeWords(change)}</li>
                      ))}
                    </ul>
                  )}
                  <p className={classes.edited}>{COPY.lastEdited(formatDate(plan.updatedAt))}</p>
                </Card>
              </li>
            ))}
          </ul>
        </PageSection>
      ) : null}
      <NextFewYears
        facts={nextYears}
        goalsFailed={goalsFailed}
        needsPlus={needsPlus}
        plans={plans}
      />
      {needsPlus && plans.length === 0 ? null : <ProjectionNotice />}
      {open?.kind === "rename" ? (
        <PlanNameDialog
          name={open.plan.name}
          error={refusal?.error ?? (refusal?.atLimit ? COPY.atLimit(plans.length) : null)}
          saving={state.saving}
          title={COPY.rename}
          onCancel={() => show(null)}
          onSave={(name) => {
            const plan = latest(open.plan);
            send({ intent: "save-plan", plan, payload: { name, changes: plan.changes } });
          }}
        />
      ) : null}
      <ConfirmDialog
        confirmLabel={COPY.delete}
        description={COPY.deleteDetail}
        error={refusal?.error}
        id="plan-delete"
        open={open?.kind === "delete"}
        pending={state.saving}
        scope="single"
        title={COPY.deleteQuestion(open?.plan.name ?? "")}
        tone="danger"
        onConfirm={() => {
          if (open) {
            send({ intent: "delete-plan", plan: open.plan });
          }
        }}
        onOpenChange={(next) => {
          if (!next) {
            show(null);
          }
        }}
      />
    </PageBody>
  );
};
