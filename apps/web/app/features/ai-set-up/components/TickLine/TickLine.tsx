import { Icon } from "@repo/ui";
import { Check } from "lucide-react";
import type { FC, ReactNode } from "react";
import { tick, tickLine } from "./TickLine.styles";

export const TickLine: FC<{ children: ReactNode }> = ({ children }) => (
  <li className={tickLine()}>
    <span className={tick()}>
      <Icon icon={Check} size="md" />
    </span>
    <span>{children}</span>
  </li>
);
