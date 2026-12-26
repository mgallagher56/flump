import { Button } from "@repo/ui";
import { useId, useLayoutEffect, useRef } from "react";
import type { FC } from "react";
import { answer, answers, card, detail, heading, words } from "./AdvertQuestion.styles";

export interface AdvertQuestionProps {
  onAccept: () => void;
  onReject: () => void;
}

/** Leaves the end of the page, whatever has focus and `HomeStopControl` room above the card. */
function useRoomBelow() {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const { body, documentElement: root } = document;
    const room = `${(ref.current?.offsetHeight ?? 0) + 32}px`;
    body.style.paddingBottom = room;
    root.style.scrollPaddingBottom = room;
    root.style.setProperty("--advert-question-room", room);
    return () => {
      body.style.paddingBottom = "";
      root.style.scrollPaddingBottom = "";
      root.style.removeProperty("--advert-question-room");
    };
  }, []);
  return ref;
}

/**
 * Asks somebody who came from one of our adverts whether a cookie may remember which one. The owner
 * chose these words on 26 December 2026. Both answers look the same, and nothing is kept until
 * one is pressed.
 */
export const AdvertQuestion: FC<AdvertQuestionProps> = ({ onAccept, onReject }) => {
  const headingId = useId();
  const ref = useRoomBelow();
  return (
    <section
      aria-labelledby={headingId}
      className={card}
      data-testid="advert-question"
      id="advert-question"
      ref={ref}
    >
      <div className={words}>
        <h2 className={heading} id={headingId}>
          Is our marketing working?
        </h2>
        <p className={detail}>
          We&apos;d like to use one cookie for 30 days to check which advert you came from. If you
          create an account, we save the advert&apos;s name with it, unless you reject.{" "}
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
