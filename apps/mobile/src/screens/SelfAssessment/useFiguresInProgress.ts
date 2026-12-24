import type { RateDatesTarget } from "@flump/finance-engine/self-assessment";
import { useState } from "react";

interface OpenedRateDates extends RateDatesTarget {
  reloads: number;
}

interface AddError {
  taxYear: string;
  message: string;
}

export function useFiguresInProgress() {
  const [adding, setAdding] = useState<string | null>(null);
  const [addError, setAddError] = useState<AddError | null>(null);
  const [opened, setOpened] = useState<OpenedRateDates | null>(null);
  return {
    adding,
    setAdding,
    addError,
    setAddError,
    opened,
    setOpened,
    inUse: adding !== null || addError !== null || opened !== null,
  };
}

export type FiguresInProgress = ReturnType<typeof useFiguresInProgress>;
