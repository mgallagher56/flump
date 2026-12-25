import { Icon } from "@repo/ui";
import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FC, ReactNode } from "react";
import { Link } from "react-router";
import { unstackMoment } from "../../motion/moments/bandMoments";
import { useGsapMoment } from "../../motion/useGsapMoment";
import { isAreaOpen, isConnectAiOpen, isPlusOpen } from "../../utils/openAreas";
import { FREE_PLAN_LIMITS_PHRASE, PLUS_SAVED_PLANS, plusPricesSentence } from "../../utils/pricing";
import { MarketingBand } from "../MarketingBand/MarketingBand";
import {
  faqAnswer,
  faqAnswerInner,
  faqAnswerText,
  faqChevron,
  faqItem,
  faqLink,
  faqList,
  faqQuestion,
} from "./HomeFAQ.styles";

export interface HomeFaqEntry {
  id: string;
  q: string;
  a: ReactNode;
}

/**
 * The home FAQ (E16 PR 12, E42 S5). Answers use the app's own area names. The pricing answer
 * matches the pricing page, so it names Flump Plus and its prices only once Plus is open to
 * everyone; the AI answer says Connect AI is part of Plus only once both are open. No answer promises a feature that does not exist today.
 */
export function homeFaqs({
  plusOpen,
  connectAiOpen,
  plansOpen = false,
}: {
  plusOpen: boolean;
  connectAiOpen: boolean;
  /** Whether people can save plans, the third thing the free plan limits. */
  plansOpen?: boolean;
}): Array<HomeFaqEntry> {
  return [
    {
      id: "bank",
      q: "Do I have to connect my bank accounts?",
      a: "No. You type in your own figures. Ballpark figures are enough to start in each area: accounts, budget, income, savings and retirement, and debt and borrowing.",
    },
    {
      id: "cover",
      q: "Which UK rules does Flump use?",
      a: "Flump is built for UK personal finance. It covers Income Tax bands, National Insurance, student loan plans 1, 2, 4, 5 and Postgraduate, pension contributions and salary sacrifice. It also shows the thresholds where take-home pay changes. It works the same whether you rent or pay a mortgage.",
    },
    {
      id: "start",
      q: "How do I get started?",
      a: "Enter a few ballpark figures: your salary, rent or mortgage, bills, savings, pension and any debts. Flump shows your net worth, what is left over each month and your breathing room straight away. You can add detail whenever you want.",
    },
    {
      id: "pricing",
      q: "Is Flump free?",
      a: plusOpen
        ? `Yes. Flump is free to use, with up to ${FREE_PLAN_LIMITS_PHRASE}. Flump Plus costs ${plusPricesSentence()} and has no limit on them.${plansOpen ? ` The free plan also saves one plan and Flump Plus saves up to ${PLUS_SAVED_PLANS}.` : ""}`
        : "Yes. Flump is free to use.",
    },
    {
      id: "ai",
      q: "Can I ask an AI assistant about my figures?",
      a: (
        <>
          Yes. Connect AI lets Claude, ChatGPT or another AI assistant answer questions from the
          figures you have saved.{plusOpen && connectAiOpen ? " It is part of Flump Plus." : ""}{" "}
          <Link className={faqLink} to="/features/ai-connection">
            About Connect AI
          </Link>
        </>
      ),
    },
  ];
}

/** The answers as this build shows them (`isPlusOpen`, read from the build's open areas). */
export const HOME_FAQS: Array<HomeFaqEntry> = homeFaqs({
  plusOpen: isPlusOpen(),
  connectAiOpen: isConnectAiOpen(),
  plansOpen: isAreaOpen("plans"),
});

/**
 * Prototype 10's cascade (owner, 28 Nov 2026): the questions start as one stack on the first and
 * deal out into the list in turn, once, started by scroll and finished by time (MK2). Transforms
 * are cleared afterwards, so an opening answer always pushes the next question down.
 */
export const faqMoment = unstackMoment("[data-deal-item]");

/**
 * "Frequently asked questions" (ROLLOUT-PLAN M1, from prototype 11), beside More detail on wide
 * screens (`pairBands` on the home page). One answer open at a time, the first on arrival. Every
 * answer is in the page; each opens in place and in order, and what follows moves down smoothly,
 * never overlapping (MK9).
 */
export const HomeFAQ: FC = () => {
  const [openId, setOpenId] = useState<string | null>(HOME_FAQS[0]?.id ?? null);
  const listRef = useRef<HTMLUListElement>(null);
  // Closed answers leave the tab order only once script runs; the server HTML keeps every answer
  // reachable for a page with no JavaScript.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  useGsapMoment(listRef, faqMoment);

  return (
    <MarketingBand
      bubbleFit="beside"
      bubbles="c"
      id="faq"
      stop="Questions"
      title="Frequently asked questions"
      tone="card"
      width="narrow"
    >
      <ul className={faqList} ref={listRef}>
        {HOME_FAQS.map((faq) => {
          const isOpen = openId === faq.id;
          return (
            <li className={faqItem} data-deal-item="" key={faq.id}>
              <button
                aria-controls={`faq-answer-${faq.id}`}
                aria-expanded={isOpen}
                className={faqQuestion}
                id={`faq-question-${faq.id}`}
                type="button"
                onClick={() => setOpenId(isOpen ? null : faq.id)}
              >
                <span>{faq.q}</span>
                <span aria-hidden="true" className={faqChevron({ open: isOpen })}>
                  <Icon icon={ChevronDown} size="sm" />
                </span>
              </button>
              <section
                aria-labelledby={`faq-question-${faq.id}`}
                className={faqAnswer({ open: isOpen })}
                data-open={isOpen}
                id={`faq-answer-${faq.id}`}
                inert={hydrated && !isOpen}
              >
                <div className={faqAnswerInner}>
                  <p className={faqAnswerText}>{faq.a}</p>
                </div>
              </section>
            </li>
          );
        })}
      </ul>
    </MarketingBand>
  );
};
