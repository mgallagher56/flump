import { Tooltip } from "@repo/ui";
import { useState } from "react";
import type { FC, ReactElement } from "react";
import { isSideMenuRail } from "../SideMenu/sideMenuRail";
import { railTooltip } from "./RailTooltip.styles";

export interface RailTooltipProps {
  /** The row's name, as its hidden text says it. */
  label: string;
  /** The row's link or button. */
  children: ReactElement;
}

/**
 * Names a side menu row on hover and keyboard focus, at once and with no fade, while the menu is
 * collapsed to icons. Open, the row shows its name, so nothing appears.
 */
export const RailTooltip: FC<RailTooltipProps> = ({ label, children }) => {
  const [open, setOpen] = useState(false);
  return (
    <Tooltip
      label={label}
      open={open}
      side="right"
      delayDuration={0}
      className={railTooltip()}
      onOpenChange={(next) => setOpen(next && isSideMenuRail())}
    >
      {children}
    </Tooltip>
  );
};
