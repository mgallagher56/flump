import { Button } from "@repo/ui";
import { useEffect, useState } from "react";
import type { FC } from "react";
import { PLUS_PAGE } from "~/features/plus/plusBenefits";
import { plusPriceLine } from "~/features/plus/plusPlans";
import { plusBuyBar } from "./PlusBuyBar.styles";

/** The heading of the order form, where every "Get Flump Plus" leads. */
export const PLUS_ORDER_ID = "plus-order";

export interface PlusBuyBarProps {
  /** The ids of the parts of the page that offer Plus themselves: no bar while one is in view. */
  offeredBy: ReadonlyArray<string>;
}

/** The price and a way to buy, in view while the page scrolls between its own offers. */
export const PlusBuyBar: FC<PlusBuyBarProps> = ({ offeredBy }) => {
  const [isShown, setIsShown] = useState(false);
  const ids = offeredBy.join(" ");
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") {
      return;
    }
    const inView = new Set<Element>();
    const observer = new IntersectionObserver((entries) => {
      for (const { isIntersecting, target } of entries) {
        if (isIntersecting) {
          inView.add(target);
        } else {
          inView.delete(target);
        }
      }
      setIsShown(inView.size === 0);
    });
    for (const id of ids.split(" ")) {
      const part = document.getElementById(id);
      if (part) {
        observer.observe(part);
      }
    }
    return () => observer.disconnect();
  }, [ids]);
  if (!isShown) {
    return null;
  }
  const classes = plusBuyBar();
  return (
    <div className={classes.root}>
      <div className={classes.bar} data-testid="plus-buy-bar" id="plus-buy-bar">
        <p className={classes.words}>
          <strong className={classes.name}>Flump Plus</strong>
          <span>From {plusPriceLine("monthly")}</span>
        </p>
        <Button asChild size="sm">
          <a href={`#${PLUS_ORDER_ID}`}>{PLUS_PAGE.get}</a>
        </Button>
      </div>
    </div>
  );
};
