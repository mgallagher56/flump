import { ExampleTag } from "@repo/ui";
import type { FC, ReactNode } from "react";
import { SoftCard } from "../SoftCard/SoftCard";
import { body, card, head, subText, titleText } from "./ExampleCard.styles";

export interface ExampleCardProps {
  title: string;
  /** One quiet line under the title: what the figures are for. */
  sub?: string;
  /** The "Example" tag. Leave it on for any card with a sample figure (STYLE-GUIDE IL5). */
  example?: boolean;
  /** Spreads the content over the card's height, for a short picture beside a tall one. */
  fill?: boolean;
  /** The tone of the band the card sits on. */
  band?: "card" | "canvas";
  children: ReactNode;
}

/**
 * A feature page's card for one picture of example figures: a title, a line under it, the
 * "Example" tag and the picture. The title is an h3, so put the card in a band with an h2.
 */
export const ExampleCard: FC<ExampleCardProps> = ({
  title,
  sub,
  example = true,
  fill = false,
  band = "card",
  children,
}) => (
  <SoftCard band={band} className={card} radius="showcase">
    <div className={head}>
      <div>
        <h3 className={titleText}>{title}</h3>
        {sub && <p className={subText}>{sub}</p>}
      </div>
      {example && <ExampleTag variant="paper" />}
    </div>
    <div className={body({ fill })}>{children}</div>
  </SoftCard>
);
