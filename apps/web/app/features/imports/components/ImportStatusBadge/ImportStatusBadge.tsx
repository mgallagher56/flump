import { DISCARD_IMPORT } from "@flump/copy/imports";
import type { ImportBatch } from "@flump/finance-engine/imports";
import { StatusBadge } from "@repo/ui";
import type { FC } from "react";
import { STATUS_LABEL, STATUS_TONE } from "../../importCopy";

export interface ImportStatusBadgeProps {
  batch: Pick<ImportBatch, "status" | "discardedAt">;
  size?: "sm";
}

/** Where an import has got to. A discarded one is stored as expired, and says "Discarded". */
export const ImportStatusBadge: FC<ImportStatusBadgeProps> = ({ batch, size }) => (
  <StatusBadge size={size} variant={batch.discardedAt ? "neutral" : STATUS_TONE[batch.status]}>
    {batch.discardedAt ? DISCARD_IMPORT.status : STATUS_LABEL[batch.status]}
  </StatusBadge>
);
