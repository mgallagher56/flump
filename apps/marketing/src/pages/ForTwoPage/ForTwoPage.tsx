import type { FC } from "react";
import { ExampleCard } from "../../components/ExampleCard/ExampleCard";
import { ExampleLines } from "../../components/ExampleLines/ExampleLines";
import { Footer } from "../../components/Footer/Footer";
import { Header } from "../../components/Header/Header";
import { HeroBand } from "../../components/HeroBand/HeroBand";
import { HeroPicture } from "../../components/HeroPicture/HeroPicture";
import { LitCtas } from "../../components/LitCtas/LitCtas";
import { MarketingBand } from "../../components/MarketingBand/MarketingBand";
import { MarketingPageShell } from "../../components/MarketingPageShell/MarketingPageShell";
import { MonthBlocks } from "../../components/MonthBlocks/MonthBlocks";
import { PageMeta } from "../../components/PageMeta/PageMeta";
import { SharingCard } from "../../components/SharingCard/SharingCard";
import { SplitBar } from "../../components/SplitBar/SplitBar";
import { StillHeroOrbs } from "../../components/StillHeroOrbs/StillHeroOrbs";
import type { HeroOrbTones } from "../../components/StillHeroOrbs/StillHeroOrbs";
import { TicketClose } from "../../components/TicketClose/TicketClose";
import { EXAMPLE_TWO, EXAMPLE_TWO_PARTS } from "../../utils/forTwoExample";
import { formatGbp } from "../../utils/pounds";
import { SIGN_UP_LABEL, signUpHref } from "../../utils/site";
import { BUDGET_FOR_TWO } from "../../utils/switchedPages";
import { beside, mainContent, pair, text, total, wideLeft } from "./ForTwoPage.styles";

/** The hero's orbs, biggest first. */
const HERO_TONES: HeroOrbTones = ["teal", "sky", "violet", "rose"];

/** What the other person gets from the `GET /household` routes. */
const OTHER_PERSON_SEES = [
  "A shared cost's name and category",
  "Your share of its monthly amount",
  "Whether it is joint",
  "A shared account's name, type and monthly balances",
  "Your first name",
  "A retirement estimate if you share one",
  "Who earns more if you both switch that on",
];

const STAYS_WITH_YOU = [
  "The amount you earn",
  "Costs and accounts you have not shared",
  "Your notes",
  "What you have left over",
];

const SharedCosts: FC = () => (
  <MarketingBand bubbles="a" id="shared" title="What you share each month" tone="card">
    <div className={wideLeft}>
      <ExampleCard title="Shared costs a month">
        <p className={total}>{formatGbp(EXAMPLE_TWO.total)}</p>
        <SplitBar format={formatGbp} label="Shared costs a month" parts={EXAMPLE_TWO_PARTS} />
        <ExampleLines
          rows={EXAMPLE_TWO.costs.map(({ id, name, joint, addedBy, monthly }) => ({
            id,
            label: name,
            tag: joint ? "Joint" : undefined,
            note: `Added by ${addedBy}`,
            value: formatGbp(monthly),
          }))}
          ruleAbove
        />
      </ExampleCard>
      <div className={beside}>
        <ExampleCard title="Shared breathing room">
          <MonthBlocks months={EXAMPLE_TWO.breathingRoom.months} />
          <ExampleLines
            rows={[
              {
                id: "money",
                label: "Money to draw on",
                value: formatGbp(EXAMPLE_TWO.breathingRoom.moneyToDrawOn),
              },
              {
                id: "essentials",
                label: "Essential costs a month",
                value: formatGbp(EXAMPLE_TWO.breathingRoom.essentials),
              },
            ]}
            ruleAbove
          />
        </ExampleCard>
        <p className={text}>Each joint cost counts at the share of the person who added it.</p>
      </div>
    </div>
  </MarketingBand>
);

const YouChoose: FC = () => (
  <MarketingBand
    id="private"
    subtitle="Nothing is shared until you choose it. Either of you can stop at any time."
    title="You choose what to share"
    tone="canvas"
  >
    <div className={pair}>
      <SharingCard items={OTHER_PERSON_SEES} kind="shown" title="What the other person sees" />
      <SharingCard items={STAYS_WITH_YOU} kind="kept" title="What stays with you" />
    </div>
  </MarketingBand>
);

/**
 * A budget for two, drawn as charts: the costs two people chose to share, added up, how long their
 * shared savings would cover them, and what each of them sees. Never a total for one person, and
 * never an income, as in the app. It has a route only while households are open to everyone
 * (`utils/switchedPages.ts`). Every figure is an example, held to the app's own shared budget by
 * `forTwoExample.test.ts`.
 */
export const ForTwoPage: FC = () => (
  <MarketingPageShell>
    <PageMeta
      description="See the costs you choose to share in one budget. Nothing is shared until you choose it."
      title={`${BUDGET_FOR_TWO.name} | Flump`}
    />

    <Header />

    <main className={mainContent} id="main" tabIndex={-1}>
      <HeroBand
        actions={<LitCtas href={signUpHref()} label={SIGN_UP_LABEL} />}
        data-testid="for-two-hero"
        label="Budget"
        lead="See the costs you choose to share in one budget."
        orbs={<StillHeroOrbs tones={HERO_TONES} />}
        picture={<HeroPicture page="ForTwoPage" />}
        title={BUDGET_FOR_TWO.name}
        titleId="for-two-title"
      />
      <SharedCosts />
      <YouChoose />
      <TicketClose tone="card" />
    </main>

    <Footer />
  </MarketingPageShell>
);
