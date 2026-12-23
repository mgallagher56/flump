import type { IconComponent } from "@flump/icons/web";
import { IconTile } from "@repo/ui";
import type { FC, ReactNode } from "react";
import { stampList, stampRow } from "./StampList.styles";

export interface StampListItem {
  id: string;
  icon: IconComponent;
  text: ReactNode;
}

export interface StampListProps {
  items: ReadonlyArray<StampListItem>;
  /** `across` sets the items side by side on wide screens; narrower ones always stack them. */
  layout?: "down" | "across";
  "aria-label"?: string;
  "data-testid"?: string;
}

/**
 * Short facts or asks, each led by a stamp that pictures it, for a list that would otherwise be
 * plain bullets. The stamps are all teal: the other tones name an area of the app (STYLE-GUIDE 2.4).
 */
export const StampList: FC<StampListProps> = ({ items, layout = "down", ...rest }) => (
  <ul {...rest} className={stampList({ layout })}>
    {items.map((item) => (
      <li className={stampRow({ layout })} key={item.id}>
        <IconTile colouredIcon icon={item.icon} tone="teal" />
        <span>{item.text}</span>
      </li>
    ))}
  </ul>
);
