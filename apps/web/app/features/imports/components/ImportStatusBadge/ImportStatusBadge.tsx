import { importStatusName } from "@flump/copy/imports";
import type { ImportBatch } from "@flump/finance-engine/imports";
import { StatusBadge } from "@repo/ui";
import type { FC } from "react";
import { STATUS_TONE } from "../../importsListCopy";

export interface ImportStatusBadgeProps {
  batch: Pick<ImportBatch, "status" | "discardedAt">;
  size?: "sm";
}

export const ImportStatusBadge: FC<ImportStatusBadgeProps> = ({ batch, size }) => (
  <StatusBadge size={size} variant={batch.discardedAt ? "neutral" : STATUS_TONE[batch.status]}>
    {importStatusName(batch)}
  </StatusBadge>
);
