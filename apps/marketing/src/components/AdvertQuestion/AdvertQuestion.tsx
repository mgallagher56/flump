import { Button } from "@repo/ui";
import { useId, useLayoutEffect, useRef } from "react";
import type { FC } from "react";
import { answer, answers, card, detail, heading, words } from "./AdvertQuestion.styles";

export interface AdvertQuestionProps {
  onAccept: () => void;
  onReject: () => void;
}

/** Leaves the end of the page, and whatever has focus, room above the card. */
function useRoomBelow() {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const { body, documentElement: root } = document;
    const room = `${(ref.current?.offsetHeight ?? 0) + 32}px`;
    body.style.paddingBottom = room;
    root.style.scrollPaddingBottom = room;
    return () => {
      body.style.paddingBottom = "";
      root.style.scrollPaddingBottom = "";
    };
  }, []);
  return ref;
}

/**
 * Asks somebody who came from one of our adverts whether a cookie may remember which one. The owner
 * approved these words on 26 December 2026. Both answers look the same, and nothing is kept until
 * one is pressed.
 */
export const AdvertQuestion: FC<AdvertQuestionProps> = ({ onAccept, onReject }) => {
  const headingId = useId();
  const ref = useRoomBelow();
  return (
    <section aria-labelledby={headingId} className={card} id="advert-question" ref={ref}>
      <div className={words}>
        <h2 className={heading} id={headingId}>
          Is our marketing working?
        </h2>
        <p className={detail}>
          We&apos;d like to use one cookie for 30 days to check which advert you came from.{" "}
          <a href="/cookies#adverts">More about this</a>
        </p>
      </div>
      <div className={answers}>
        <Button className={answer} onClick={onReject} type="button" variant="secondary">
          Reject
        </Button>
        <Button className={answer} onClick={onAccept} type="button" variant="secondary">
          Accept
        </Button>
      </div>
    </section>
  );
};
