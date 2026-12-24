import { useState } from "react";
import type { AiSetUpConnection } from "./loadAiSetUp.server";

export interface OpenApproval {
  app: AiSetUpConnection | null;
  isOneOfSeveral: boolean;
  isConnectedToo: boolean;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

export function useOpenApproval(
  apps: ReadonlyArray<AiSetUpConnection>,
  isAsking: boolean,
): OpenApproval {
  const [openedId, setOpenedId] = useState<string | null>(null);
  const [hasOpened, setHasOpened] = useState(false);
  const waiting = apps.filter(({ status }) => status === "pending");
  const opened = waiting.find(({ id }) => id === openedId);
  const app = opened ?? waiting[0] ?? null;

  if (openedId !== null && !opened) {
    setOpenedId(null);
  } else if (isAsking && !hasOpened && app) {
    setHasOpened(true);
    setOpenedId(app.id);
  }

  return {
    app,
    isOneOfSeveral: waiting.length > 1,
    isConnectedToo: apps.some(
      ({ status, clientId }) => status === "approved" && clientId === app?.clientId,
    ),
    isOpen: opened !== undefined,
    onOpenChange: (isOpen) =>
      setOpenedId((now) => (isOpen ? (app?.id ?? null) : now === app?.id ? null : now)),
  };
}
