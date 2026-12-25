import type { IconComponent } from "@flump/icons/web";
import { Button, Heading, IconTile } from "@repo/ui";
import type { FC, ReactNode } from "react";
import { PLUS_PAGE } from "~/features/plus/plusBenefits";
import { plusPriceLine } from "~/features/plus/plusPlans";
import { PLUS_ORDER_ID } from "../PlusBuyBar/PlusBuyBar";
import { plusBenefit } from "./PlusBenefit.styles";

export interface PlusBenefitProps {
  id: string;
  icon: IconComponent;
  title: string;
  text: string;
  /** Offers Plus under the words; off for somebody who has it. */
  canBuy: boolean;
  /** Drawn beside the words. */
  picture?: ReactNode;
  beside?: "start" | "end";
  tinted?: boolean;
  children?: ReactNode;
}

/** One thing Plus adds: what it is called, what it does, a way to buy and pictures of it. */
export const PlusBenefit: FC<PlusBenefitProps> = ({
  id,
  icon,
  title,
  text,
  canBuy,
  picture,
  beside,
  tinted = false,
  children,
}) => {
  const classes = plusBenefit({ tinted, beside });
  return (
    <section aria-labelledby={`${id}-title`} className={classes.root} data-testid={id} id={id}>
      <div className={classes.top}>
        <div className={classes.words}>
          <IconTile icon={icon} tone="teal" />
          <Heading as="h2" id={`${id}-title`} size="xl">
            {title}
          </Heading>
          <p className={classes.text}>{text}</p>
          {canBuy ? (
            <div className={classes.buy}>
              <Button asChild variant="outline">
                <a href={`#${PLUS_ORDER_ID}`}>{PLUS_PAGE.get}</a>
              </Button>
              <span className={classes.price}>From {plusPriceLine("monthly")}</span>
            </div>
          ) : null}
        </div>
        {picture}
      </div>
      {children}
    </section>
  );
};
