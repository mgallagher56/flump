import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { fetchPlanUseDialog } from "../components/PlanUseDialog/planUseDialogFile";
import type { PlanUseDialogComponent } from "../components/PlanUseDialog/planUseDialogFile";
import { PLAN_CHANGE_PARAM, PLAN_PARAM } from "../plans";
import type { PlanUseRequest } from "../plans";

export function usePlanUse(
  loaded: PlanUseRequest | null,
  onFail: () => void,
): { request: PlanUseRequest; Form: PlanUseDialogComponent; close: () => void } | null {
  const [, setParams] = useSearchParams();
  const [request, setRequest] = useState<PlanUseRequest | null>(null);
  const [Form, setForm] = useState<PlanUseDialogComponent | null>(null);

  const handled = useRef<PlanUseRequest | null>(null);

  useEffect(() => {
    if (loaded === null || handled.current === loaded) {
      return;
    }
    handled.current = loaded;
    if (loaded.failed) {
      onFail();
    } else {
      fetchPlanUseDialog().then((component) => {
        setForm(() => component);
        setRequest(loaded);
      }, onFail);
    }
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete(PLAN_PARAM);
        next.delete(PLAN_CHANGE_PARAM);
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  }, [loaded, onFail, setParams]);

  return request && Form ? { request, Form, close: () => setRequest(null) } : null;
}
