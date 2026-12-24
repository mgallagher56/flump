import type { PlanDto, SavePlanRequest } from "@flump/api-contract";
import { PLAN_A_CHANGE } from "@flump/copy/planAChange";
import { useEffect, useRef } from "react";
import { useFetcher } from "react-router";
import { VERSION_FIELD } from "~/services/conflict";
import type { PlanIntent } from "../plans";

export interface PlanSaveRequest {
  intent: PlanIntent;
  plan?: Pick<PlanDto, "id" | "updatedAt">;
  payload?: SavePlanRequest;
}

export interface PlanSaveAnswer {
  success: boolean;
  plan?: PlanDto;
  error?: string;
  conflict?: boolean;
  atLimit?: boolean;
}

export interface PlanSaveState {
  saving: boolean;
  error: string | null;
  atLimit: boolean;
}

export const planSaveError = ({ conflict, error }: PlanSaveAnswer): string | null =>
  conflict ? PLAN_A_CHANGE.conflict : (error ?? null);

export function usePlanSave(onAnswer: (answer: PlanSaveAnswer) => void): {
  save: (request: PlanSaveRequest) => void;
  state: PlanSaveState;
} {
  const fetcher = useFetcher<PlanSaveAnswer>();
  const answer = fetcher.state === "idle" ? fetcher.data : undefined;
  const lastAdd = useRef<{ body: string; key: string } | null>(null);
  const onAnswerRef = useRef(onAnswer);
  useEffect(() => {
    onAnswerRef.current = onAnswer;
  }, [onAnswer]);
  useEffect(() => {
    if (answer) {
      onAnswerRef.current(answer);
    }
  }, [answer]);

  const save = ({ intent, plan, payload }: PlanSaveRequest) => {
    const form = new FormData();
    form.set("intent", intent);
    if (plan) {
      form.set("id", plan.id);
      form.set(VERSION_FIELD, plan.updatedAt);
    }
    if (payload) {
      form.set("payload", JSON.stringify(payload));
    }
    if (intent === "create-plan") {
      const body = JSON.stringify(payload);
      if (lastAdd.current?.body !== body) {
        lastAdd.current = { body, key: crypto.randomUUID() };
      }
      form.set("key", lastAdd.current.key);
    }
    void fetcher.submit(form, { method: "post" });
  };

  return {
    save,
    state: {
      saving: fetcher.state !== "idle",
      error: answer ? planSaveError(answer) : null,
      atLimit: answer?.atLimit === true,
    },
  };
}
