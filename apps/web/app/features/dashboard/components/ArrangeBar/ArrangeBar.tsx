import { HOME_ARRANGE } from "@flump/copy/homeArrange";
import { Plus } from "@flump/icons/web";
import { Button, Icon } from "@repo/ui";
import { useEffect, useRef } from "react";
import type { FC } from "react";
import { arrangeBar, arrangeHint } from "./ArrangeBar.styles";

export interface ArrangeBarProps {
  /** The order is not the default one, so there is something to put back. */
  canReset: boolean;
  onAdd: () => void;
  onReset: () => void;
  onDone: () => void;
}

const ARRANGE_ADD_ID = "home-arrange-add";

/** The bar over Home while it is being changed. Takes focus as it opens, so its hint is read out. */
export const ArrangeBar: FC<ArrangeBarProps> = ({ canReset, onAdd, onReset, onDone }) => {
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    bar.current?.focus({ preventScroll: true });
  }, []);
  return (
    <section
      aria-describedby="home-arrange-hint"
      aria-label={HOME_ARRANGE.bar}
      className={arrangeBar()}
      data-testid="home-arrange-bar"
      id="home-arrange-bar"
      ref={bar}
      tabIndex={-1}
    >
      <p className={arrangeHint()} id="home-arrange-hint">
        {HOME_ARRANGE.hint}
      </p>
      {canReset ? (
        <Button
          data-testid="home-arrange-reset"
          flush="start"
          id="home-arrange-reset"
          size="sm"
          variant="ghost"
          onClick={onReset}
        >
          {HOME_ARRANGE.resetOrder}
        </Button>
      ) : null}
      <Button
        aria-haspopup="dialog"
        data-testid={ARRANGE_ADD_ID}
        id={ARRANGE_ADD_ID}
        size="sm"
        variant="outline"
        onClick={onAdd}
      >
        <Icon icon={Plus} size="sm" stamp="small" />
        {HOME_ARRANGE.add}
      </Button>
      <Button data-testid="home-arrange-done" id="home-arrange-done" size="sm" onClick={onDone}>
        {HOME_ARRANGE.done}
      </Button>
    </section>
  );
};
