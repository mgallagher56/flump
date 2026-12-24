import { ArrowRight, Check, Link2, WifiOff } from "lucide-react";
import type { FC } from "react";
import { BalanceBars } from "../../components/BalanceBars/BalanceBars";
import { ExampleCard } from "../../components/ExampleCard/ExampleCard";
import { ExampleInset } from "../../components/ExampleInset/ExampleInset";
import { ExampleLines } from "../../components/ExampleLines/ExampleLines";
import { Footer } from "../../components/Footer/Footer";
import { Header } from "../../components/Header/Header";
import { HeroBand } from "../../components/HeroBand/HeroBand";
import { HeroPicture } from "../../components/HeroPicture/HeroPicture";
import { LitCtas } from "../../components/LitCtas/LitCtas";
import { MarketingBand } from "../../components/MarketingBand/MarketingBand";
import { MarketingPageShell } from "../../components/MarketingPageShell/MarketingPageShell";
import { PageMeta } from "../../components/PageMeta/PageMeta";
import { SettleRibbons } from "../../components/SettleRibbons/SettleRibbons";
import { SplitBar } from "../../components/SplitBar/SplitBar";
import { StillHeroOrbs } from "../../components/StillHeroOrbs/StillHeroOrbs";
import type { HeroOrbTones } from "../../components/StillHeroOrbs/StillHeroOrbs";
import { TicketClose } from "../../components/TicketClose/TicketClose";
import {
  EXAMPLE_BILL,
  EXAMPLE_FOREIGN_COST,
  EXAMPLE_OFFLINE,
  EXAMPLE_SPLITS,
  EXAMPLE_TRIP,
} from "../../utils/groupExpensesExample";
import { formatGbpPence } from "../../utils/pounds";
import { SIGN_UP_LABEL, signUpHref, splitBillHref } from "../../utils/site";
import { GROUP_EXPENSES } from "../../utils/switchedPages";
import {
  amount,
  billLink,
  billPicture,
  billRow,
  billTitle,
  billWords,
  exchange,
  insetTitle,
  linkPill,
  mainContent,
  pair,
  quiet,
  text,
  three,
} from "./GroupExpensesPage.styles";

/** The hero's orbs, biggest first. */
const HERO_TONES: HeroOrbTones = ["sky", "rose", "teal", "violet"];

const euros = new Intl.NumberFormat("en-GB", { style: "currency", currency: "EUR" });

const BILL_PARTS = Array.from({ length: EXAMPLE_BILL.people }, (_, index) => ({
  id: `person-${index + 1}`,
  name: `Person ${index + 1}`,
  amount: EXAMPLE_BILL.each,
  tone: "teal" as const,
  mark: formatGbpPence(EXAMPLE_BILL.each),
}));

const WhoOwesWhat: FC = () => (
  <MarketingBand
    bubbles="a"
    id="how"
    subtitle="A trip for three. Everyone paid for something."
    title="See who owes what"
    tone="card"
  >
    <ExampleCard
      sub={`${formatGbpPence(EXAMPLE_TRIP.each)} each`}
      title={`${EXAMPLE_TRIP.name}: ${formatGbpPence(EXAMPLE_TRIP.total)}`}
    >
      <div className={pair}>
        <BalanceBars balances={EXAMPLE_TRIP.balances} label="Who owes what" />
        <ExampleInset>
          <h4 className={insetTitle}>One way to settle up</h4>
          <SettleRibbons payments={EXAMPLE_TRIP.payments} />
        </ExampleInset>
      </div>
    </ExampleCard>
  </MarketingBand>
);

const WaysToSplit: FC = () => (
  <MarketingBand id="split" title="Split it your way" tone="canvas">
    <div className={three}>
      {EXAMPLE_SPLITS.map(({ id, title, what, amount: cost, how, parts }) => (
        <ExampleCard
          band="canvas"
          key={id}
          sub={[`${what}: ${formatGbpPence(cost)}`, how].filter(Boolean).join(" ")}
          title={title}
        >
          <SplitBar label={what} list parts={parts} />
        </ExampleCard>
      ))}
    </div>
  </MarketingBand>
);

const AwayTogether: FC = () => (
  <MarketingBand bubbles="c" id="more" title="Made for being away together" tone="card">
    <div className={three}>
      <ExampleCard example={false} title="Share a link">
        <ExampleInset>
          <span className={linkPill}>
            <Link2 aria-hidden="true" size={16} />
            {EXAMPLE_TRIP.name} group link
          </span>
          <ExampleLines
            rows={[
              { id: "look", label: "Anyone with the link", value: "Can look" },
              {
                id: "join",
                label: "With a free account",
                value: "Can join under their name and add costs",
              },
            ]}
            ruleAbove
          />
        </ExampleInset>
        <p className={text}>Anyone in the group with an account can turn the link on or off.</p>
      </ExampleCard>
      <ExampleCard title="Spend in another currency">
        <ExampleInset className={exchange}>
          <div>
            <p className={quiet}>{EXAMPLE_FOREIGN_COST.what}</p>
            <p className={amount}>{euros.format(EXAMPLE_FOREIGN_COST.euros)}</p>
          </div>
          <ArrowRight aria-hidden="true" />
          <div>
            <p className={quiet}>€1 is {formatGbpPence(EXAMPLE_FOREIGN_COST.rate)}</p>
            <p className={amount}>{formatGbpPence(EXAMPLE_FOREIGN_COST.pounds)}</p>
          </div>
        </ExampleInset>
        <p className={text}>
          Flump starts from that day&apos;s exchange rate and you can change it.
        </p>
      </ExampleCard>
      <ExampleCard title="Add costs with no signal">
        <ExampleInset>
          <ExampleLines
            rows={[
              {
                id: "waiting",
                label: EXAMPLE_OFFLINE.waiting.what,
                note: (
                  <>
                    <WifiOff aria-hidden="true" size={12} /> Not sent yet
                  </>
                ),
                value: formatGbpPence(EXAMPLE_OFFLINE.waiting.amount),
              },
              {
                id: "sent",
                label: EXAMPLE_OFFLINE.sent.what,
                note: (
                  <>
                    <Check aria-hidden="true" size={12} /> Sent
                  </>
                ),
                value: formatGbpPence(EXAMPLE_OFFLINE.sent.amount),
              },
            ]}
          />
        </ExampleInset>
        <p className={text}>
          In the Flump app, a cost you add with no signal is kept on your phone and sent when you
          are back online.
        </p>
      </ExampleCard>
    </div>
  </MarketingBand>
);

const OneBill: FC = () => (
  <MarketingBand bubbles="b" id="bill" labelledBy="bill-title" tone="canvas">
    <div className={billRow}>
      <div className={billWords}>
        <h2 className={billTitle} id="bill-title">
          Just one bill?
        </h2>
        <p className={text}>Split a bill and a tip equally. You do not need an account.</p>
        <a className={billLink} href={splitBillHref()}>
          Open Split a bill
        </a>
      </div>
      <ExampleInset className={billPicture}>
        <SplitBar label="What each person pays" parts={BILL_PARTS} />
        <p className={quiet}>
          {formatGbpPence(EXAMPLE_BILL.bill)} and a {EXAMPLE_BILL.tipPercent}% tip, shared by{" "}
          {EXAMPLE_BILL.people}. Example.
        </p>
      </ExampleInset>
    </div>
  </MarketingBand>
);

/**
 * Group expenses, drawn as charts: who owes what on an example trip, the three ways to split a
 * cost, what helps while away, and the calculator for a single bill. It has a route only while the
 * feature is open to everyone (`utils/switchedPages.ts`). Every figure is an example, held to what
 * the app works out by `groupExpensesExample.test.ts`.
 */
export const GroupExpensesPage: FC = () => (
  <MarketingPageShell>
    <PageMeta
      description="Share the costs of a trip or a home. Add what each person paid and Flump works out who owes what. It is always free to use."
      title={`${GROUP_EXPENSES.name} | Flump`}
    />

    <Header />

    <main className={mainContent} id="main" tabIndex={-1}>
      <HeroBand
        actions={<LitCtas href={signUpHref()} label={SIGN_UP_LABEL} />}
        data-testid="group-expenses-hero"
        label={GROUP_EXPENSES.name}
        lead="Add what each person paid and Flump works out who owes what."
        note="Always free to use."
        orbs={<StillHeroOrbs tones={HERO_TONES} />}
        picture={<HeroPicture page="GroupExpensesPage" />}
        title="Share costs with other people"
        titleId="group-expenses-title"
      />
      <WhoOwesWhat />
      <WaysToSplit />
      <AwayTogether />
      <OneBill />
      <TicketClose tone="card" />
    </main>

    <Footer />
  </MarketingPageShell>
);
