import { Check, Sparkles } from "lucide-react";
import type { FC } from "react";
import { AmountBars } from "../../components/AmountBars/AmountBars";
import { BarChart } from "../../components/BarChart/BarChart";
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
import { RunningTotal } from "../../components/RunningTotal/RunningTotal";
import { StillHeroOrbs } from "../../components/StillHeroOrbs/StillHeroOrbs";
import type { HeroOrbTones } from "../../components/StillHeroOrbs/StillHeroOrbs";
import { TicketClose } from "../../components/TicketClose/TicketClose";
import { UnverifiedLabel } from "../../components/UnverifiedLabel/UnverifiedLabel";
import { isAreaOpen } from "../../utils/openAreas";
import { formatGbp, formatGbpPence } from "../../utils/pounds";
import {
  EXAMPLE_COMPANY,
  EXAMPLE_HOURS,
  EXAMPLE_INVOICE,
  EXAMPLE_POT_BARS,
  EXAMPLE_RECEIPT,
  EXAMPLE_TAX_POT,
  EXAMPLE_TAX_YEAR,
  EXAMPLE_YEARS,
  hoursInWords,
} from "../../utils/selfEmployedExample";
import { SIGN_UP_LABEL, signUpHref } from "../../utils/site";
import { SELF_EMPLOYED } from "../../utils/switchedPages";
import {
  amount,
  cards,
  companyRow,
  companyTitle,
  companyWords,
  estimateLabel,
  mainContent,
  paidPill,
  quiet,
  readMark,
  reading,
  receipt,
  stepPicture,
  steps,
  text,
  underSteps,
  years,
} from "./SelfEmployedPage.styles";

/** The hero's orbs, biggest first. */
const HERO_TONES: HeroOrbTones = ["rose", "teal", "sky", "violet"];

const LEAD = "Log your hours, make your invoices and see an estimate of your tax bill.";

const WorkToTaxBill: FC = () => (
  <MarketingBand bubbles="b" id="how" title="From work to tax bill" tone="card">
    <ol className={steps}>
      <li>
        <ExampleCard fill title="Log your hours">
          <ExampleInset className={stepPicture}>
            <BarChart bars={EXAMPLE_HOURS} format={hoursInWords} label="Hours in a week" />
          </ExampleInset>
          <p className={text}>Type them in or run the timer while you work.</p>
        </ExampleCard>
      </li>
      <li>
        <ExampleCard fill title="Make the invoice">
          <ExampleInset className={stepPicture}>
            <strong className={quiet}>Invoice {EXAMPLE_INVOICE.number}</strong>
            <ExampleLines
              rows={[
                {
                  id: "work",
                  label: `${EXAMPLE_INVOICE.hours} hours at ${formatGbpPence(EXAMPLE_INVOICE.rate)}`,
                  value: formatGbpPence(EXAMPLE_INVOICE.total),
                },
                { id: "total", label: "Total", value: formatGbpPence(EXAMPLE_INVOICE.total) },
              ]}
            />
          </ExampleInset>
          <p className={text}>Use your own number. Print it or save it as a PDF.</p>
        </ExampleCard>
      </li>
      <li>
        <ExampleCard fill title="Mark it as paid">
          <ExampleInset className={stepPicture}>
            <p className={amount}>{formatGbpPence(EXAMPLE_INVOICE.total)}</p>
            <span className={paidPill}>
              <Check aria-hidden="true" size={16} />
              Paid {EXAMPLE_INVOICE.paidOn}
            </span>
          </ExampleInset>
          <p className={text}>Add the income to your Self Assessment records in the same step.</p>
        </ExampleCard>
      </li>
      <li>
        <ExampleCard fill title="See the estimate">
          <ExampleInset className={stepPicture}>
            <p className={quiet}>Estimated tax bill</p>
            <p className={amount}>{formatGbpPence(EXAMPLE_TAX_YEAR.bill)}</p>
            <UnverifiedLabel className={estimateLabel} />
          </ExampleInset>
          <p className={text}>Flump estimates your tax bill for the year from your records.</p>
        </ExampleCard>
      </li>
    </ol>
    <p className={underSteps}>Flump does not send anything to HMRC.</p>
  </MarketingBand>
);

const LeftAfterTax: FC = () => {
  const withTaxPot = isAreaOpen("taxPot");
  const { bill, monthly, start, due } = EXAMPLE_TAX_POT;
  return (
    <MarketingBand id="remaining" title="See what is remaining after tax" tone="canvas">
      <div className={cards({ columns: withTaxPot ? "even" : "one" })}>
        <ExampleCard
          band="canvas"
          sub={`Self-employed, ${EXAMPLE_TAX_YEAR.taxYear}, England`}
          title={`${formatGbpPence(EXAMPLE_TAX_YEAR.left)} remaining from ${formatGbpPence(EXAMPLE_TAX_YEAR.income)}`}
        >
          <RunningTotal
            label="From income to what is remaining"
            left={{ name: "Remaining", tone: "teal" }}
            start={{ name: "Income", amount: EXAMPLE_TAX_YEAR.income, tone: "sky" }}
            takenOff={EXAMPLE_TAX_YEAR.takenOff}
          />
          <UnverifiedLabel className={estimateLabel} />
        </ExampleCard>
        {withTaxPot && (
          <ExampleCard
            band="canvas"
            fill
            sub="An estimate that counts one account you choose"
            title={`Tax pot: ${formatGbp(monthly)} a month would reach the bill`}
          >
            <BarChart
              bars={EXAMPLE_POT_BARS}
              grow
              label="Tax pot"
              names="ends"
              summary={`The pot holds ${formatGbp(start)} in December 2026. Adding ${formatGbp(monthly)} each month reaches ${formatGbp(bill)} by ${due}`}
              target={{ value: bill, label: `Estimated bill: ${formatGbp(bill)}` }}
              tone="sage"
            />
            <p className={quiet}>
              HMRC may also ask for payments on account. This example does not include them. You can
              choose to include them in your own monthly amount.
            </p>
            <UnverifiedLabel className={estimateLabel} />
          </ExampleCard>
        )}
      </div>
    </MarketingBand>
  );
};

/** Both years' bars, and both charts, on one scale: the largest amount in either. */
const YEARS_TOP = Math.max(...EXAMPLE_YEARS.flatMap(({ bars }) => bars.map((bar) => bar.value)));

const Records: FC = () => {
  const withReceipts = isAreaOpen("receiptReading");
  return (
    <MarketingBand bubbles="c" id="records" title="Keep your records together" tone="card">
      <div className={cards({ columns: withReceipts ? "firstWider" : "one" })}>
        {withReceipts && (
          <ExampleCard fill title="Fill in from receipt">
            <div className={reading}>
              <div className={receipt}>
                <strong>{EXAMPLE_RECEIPT.paidTo}</strong>
                <p>{EXAMPLE_RECEIPT.date}</p>
                {EXAMPLE_RECEIPT.items.map((item) => (
                  <p key={item.name}>
                    {item.name} {formatGbpPence(item.amount)}
                  </p>
                ))}
                <strong>{formatGbpPence(EXAMPLE_RECEIPT.total)}</strong>
              </div>
              <Sparkles aria-hidden="true" className={readMark} />
              <ExampleInset>
                <ExampleLines
                  rows={[
                    { id: "paid-to", label: "Paid to", value: EXAMPLE_RECEIPT.paidTo },
                    { id: "date", label: "Date", value: EXAMPLE_RECEIPT.shortDate },
                    {
                      id: "amount",
                      label: "Amount",
                      value: formatGbpPence(EXAMPLE_RECEIPT.total),
                    },
                  ]}
                />
              </ExampleInset>
            </div>
            <p className={text}>
              AI reads the photo and you check the record before saving. This is optional. If you
              turn it on, the photo is sent to an outside AI service to be read.
            </p>
          </ExampleCard>
        )}
        <ExampleCard title="Year by year">
          <div className={years}>
            {EXAMPLE_YEARS.map(({ name, bars }) => (
              <div key={name}>
                <p className={quiet}>{name}</p>
                <BarChart bars={bars} label={name} max={YEARS_TOP} />
              </div>
            ))}
          </div>
          <p className={text}>
            See each tax year side by side. You can copy regular income and expenses from an earlier
            one.
          </p>
        </ExampleCard>
      </div>
    </MarketingBand>
  );
};

const Company: FC = () => (
  <MarketingBand bubbles="b" id="company" labelledBy="company-title" tone="canvas">
    <div className={companyRow}>
      <div className={companyWords}>
        <h2 className={companyTitle} id="company-title">
          If you run a company
        </h2>
        <p className={text}>
          Keep track of what it pays for and what it owes you. Each payment can have its receipt.
        </p>
        <p className={quiet}>This is your own record, not the company&apos;s accounts.</p>
      </div>
      <ExampleCard
        band="canvas"
        sub={`${formatGbpPence(EXAMPLE_COMPANY.yearly)} a year`}
        title={`${formatGbpPence(EXAMPLE_COMPANY.monthly)} a month in regular costs`}
      >
        <AmountBars bars={EXAMPLE_COMPANY.costs} label="Regular costs a month" />
        <ExampleInset>
          <ExampleLines
            rows={[
              {
                id: "owed",
                label: "The company owes you",
                value: formatGbpPence(EXAMPLE_COMPANY.owed),
              },
            ]}
          />
        </ExampleInset>
      </ExampleCard>
    </div>
  </MarketingBand>
);

/**
 * Working for yourself, drawn as charts: hours to invoice to tax estimate, what is left after tax,
 * the records and, for someone who runs a company, what it pays for. It has a route only while the
 * work log is open to everyone (`utils/switchedPages.ts`). The tax pot, filling in from a receipt
 * and the company band each wait for a switch of their own. Every figure is an example, held to
 * what the app works out by `selfEmployedExample.test.ts`.
 */
export const SelfEmployedPage: FC = () => {
  const withCompany = isAreaOpen("business");
  return (
    <MarketingPageShell>
      <PageMeta description={LEAD} title={`${SELF_EMPLOYED.name} | Flump`} />

      <Header />

      <main className={mainContent} id="main" tabIndex={-1}>
        <HeroBand
          actions={<LitCtas href={signUpHref()} label={SIGN_UP_LABEL} />}
          data-testid="self-employed-hero"
          label="Income"
          lead={LEAD}
          orbs={<StillHeroOrbs tones={HERO_TONES} />}
          picture={<HeroPicture page="SelfEmployedPage" />}
          title={SELF_EMPLOYED.name}
          titleId="self-employed-title"
        />
        <WorkToTaxBill />
        <LeftAfterTax />
        <Records />
        {withCompany && <Company />}
        {/* Bands alternate, so the close takes the company band's tone while that is closed. */}
        <TicketClose tone={withCompany ? "card" : "canvas"} />
      </main>

      <Footer />
    </MarketingPageShell>
  );
};
