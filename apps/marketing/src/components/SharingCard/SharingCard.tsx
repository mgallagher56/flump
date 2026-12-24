import { Check, Eye, Lock } from "lucide-react";
import type { FC } from "react";
import { SoftCard } from "../SoftCard/SoftCard";
import { card, disc, head, item, list, titleText } from "./SharingCard.styles";

export interface SharingCardProps {
  title: string;
  /** `shown`: what somebody else sees (an eye, then ticks). `kept`: what stays private (locks). */
  kind: "shown" | "kept";
  items: ReadonlyArray<string>;
}

const ICONS = { shown: { head: Eye, line: Check }, kept: { head: Lock, line: Lock } } as const;

/**
 * A plain list of what is shared, or of what is not. The title says which; the icons only repeat it.
 * The title is an h3, so put the card in a band with an h2.
 */
export const SharingCard: FC<SharingCardProps> = ({ title, kind, items }) => {
  const { head: HeadIcon, line: LineIcon } = ICONS[kind];
  return (
    <SoftCard band="canvas" className={card} radius="showcase">
      <div className={head}>
        <span aria-hidden="true" className={disc({ kind })}>
          <HeadIcon size={24} />
        </span>
        <h3 className={titleText}>{title}</h3>
      </div>
      <ul className={list({ kind })}>
        {items.map((text) => (
          <li className={item} key={text}>
            {text}
            <LineIcon aria-hidden="true" size={kind === "shown" ? 18 : 16} />
          </li>
        ))}
      </ul>
    </SoftCard>
  );
};
