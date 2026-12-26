# Pay history (24 December 2026)

Marc, 24 December 2026: "We also don't track any history for income, so that's something we should do". He then agreed to the plan with all three steps ("the ideas are all good", 24 December 2026, 12:22 AM). Its pictures showed the pay bar in place of the strip of three, and the stepped line under it.

## What is kept

One row in `pay_history` for each time pay changes: the kind (a yearly salary, an hourly rate or a month's take-home), the amount and the month it was paid from. The pay on the profile stays the one figure every page reads. Once that pay has a row, the newest row equals it.

## The rules

- A profile save that changes pay writes the history in the same transaction (`planPayChange` in `pay-history-rules.ts`). Saving the same pay again adds nothing, which matters because older phone apps send every field back.
- The first change also keeps the pay held until then, with no month, because nobody was asked when it began. Nothing is filled in ahead of that for people who already have pay saved.
- One row a month: a second change in the same month replaces the first.
- A person can say a new amount puts right a mistake. The newest row is then corrected and no rise or cut appears. It takes no month. Pay saved without saying so, as on the website's Profile page, can be marked a correction straight after: the row before it goes and the new pay takes its month. That is refused once the row has changed, since the row before may then be real earlier pay.
- A change saved without a month counts from the month it was saved in. The website asks for the month straight after a save and the phone asks before one, and either can change it later. An older app gives no month and an AI app may leave it out, so the title's "since" can be the month of saving until the person says otherwise.
- Only the save that added the newest row offers "I was fixing a mistake". Pay put back to what it was takes its new row away, and asks nothing: the row left is earlier pay with its own month.
- Undoing a set of changes from an AI app takes back what that change did to the history. A month the person has since given to the pay before stays, and where they said the change put right the pay before, the restored pay gets that month back.
- At most 100 rows are kept. A change of pay past that drops the oldest, so a save is never refused for its history.
- The phone keeps a correction and a later change made offline as two changes. A month Flump refuses because the history has moved on is left out, and the pay counts from this month.
- Pay with no month is dated before other earlier pay is added, since nobody can say which came first until then.
- Outside the UK only the typed take-home counts as pay.
- Set-up counts as one answer.
- For hourly pay the rate is the pay. Logging hours moves the yearly salary Flump works out, and adds no row.
- The pay held now takes only its month in the history; its amount changes in the pay details.

## How it is drawn

- **Where your pay goes** is one bar of a month's pay before tax: take-home pay, Income Tax, National Insurance, pension, then student loan, always in that order. It takes the place of the strip of three. The list under it is its key and holds each part's amount and share, with a working where one part alone explains the figure (tax and National Insurance are worked out together in the hero's working), so the bar has no labels or legend, as Budget's ring.
- **Pay over time** is a stepped line, because pay holds until it changes. It is drawn from two dated changes of the same kind, says that its scale does not start at zero, and writes the first and latest amounts. It names each change by its amount and month and never calls one good or bad.
- Colours: take-home pay `series1`, Income Tax `series4`, National Insurance `series5`, pension `series6`, student loan `chart.other`; the line is `series5` on `surface.subtle`.
- The website and the phone show the same. On the phone past pay is read and changed online only; while a pay change waits on the phone, the list shows what Flump holds and says so.

## Who sees it

The person alone. No household view shows it. An AI app the person connects can read it from 12 January 2027 (superseded by [26 December 2026](./2026-12-26-past-pay-through-an-ai-app.md); until then no AI tool read it). An AI app can say which month a new amount of pay began (superseded by [26 December 2026](./2026-12-26-links-names-and-pay-months-through-an-ai-app.md)). It is in the export, cleared by a reset of financial data and deleted with the account. The privacy notice says so from version 0.19, which applies from 12 January 2027; past pay is kept from the release that carries it.
