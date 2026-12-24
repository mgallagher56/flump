import { Button } from "@repo/ui";
import { useId } from "react";
import type { FC } from "react";
import { answer, answers, card, detail, heading, words } from "./AdvertQuestion.styles";

export interface AdvertQuestionProps {
  onAccept: () => void;
  onReject: () => void;
}

function holdRoomBelow(card: HTMLElement) {
  const { body, documentElement: root } = document;
  const room = `${card.offsetHeight + 32}px`;
  body.style.paddingBottom = room;
  root.style.scrollPaddingBottom = room;
  root.style.setProperty("--advert-question-room", room);
  return () => {
    body.style.paddingBottom = "";
    root.style.scrollPaddingBottom = "";
    root.style.removeProperty("--advert-question-room");
  };
}

export const AdvertQuestion: FC<AdvertQuestionProps> = ({ onAccept, onReject }) => {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className={card}
      data-testid="advert-question"
      id="advert-question"
      ref={holdRoomBelow}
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
