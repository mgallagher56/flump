import { PLUS_NAME } from "@flump/copy/menuWords";
import { StatusBadge } from "@repo/ui";
import type { FC } from "react";

/** Beside what is part of Flump Plus while somebody looks around with an example. It has no price. */
export const PlusTag: FC = () => (
  <StatusBadge size="sm" variant="info">
    {PLUS_NAME}
  </StatusBadge>
);
