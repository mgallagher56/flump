# Look around with an example (2026-12-24)

The owner asked whether people should be able to preview the web and phone apps before creating an account, "populated with sample data, so they choose from a persona most similar to them". They then asked for "a little floating segmented control" to switch between examples, for whole people such as "PAYE £30k income, £1k debt, renting, Pension £5k", for "a persona which is a couple", and for a description of each one on the page before the preview. Shown the drawings, they answered on 24 December 2026: "looks good to build now".

- **Where it is.** A second button on the phone's sign-in screen first, then the web app, then a second button on the marketing site.
- **What it shows.** The signed-in app's own pages, filled in from figures built into the app (`packages/example`). There is no shared demo account and nothing is sent to the server. The example has its own session, API client and query client, so it cannot read or change a real account, and it keeps nothing on the phone apart from the colour theme if that is changed.
- **What says so.** A dark bar on every page that cannot be closed. A switch between examples floats where the plus is, and pressing the chosen one shows its figures.
- **What would save.** It opens "This is an example" straight away, in place of the form. Nothing is carried over when somebody creates an account.
- **Which examples.** Renting and Mortgage first. Self-employed, a couple and Retiring follow as the areas they need open. An example is offered only once every area it needs is open to everyone.
- **Flump Plus.** Its pages are filled in and carry a "Flump Plus" tag, only while the `plus` area is open. No price is shown. Connect AI has a row in the menu, because Settings, where it is opened from, is not part of an example.
- **Rollout.** The `exampleView` area, off by default.

**On the web** the session chose these, and the owner has not answered them one by one:

- The choice is a cookie, `flump_example`, which holds the example's name and nothing about the person. It ends with the browser session and is cleared on signing in.
- The server answers from the built-in figures. It gives the visitor a stand-in session only on listed pages (`examplePaths.ts`), so a new page is closed in an example until it is listed.
- Connect AI has a page of its own at `/app/connect-ai`, because Settings is closed. The account picture is hidden, and "Leave the example" is in the menus and goes to the marketing site.
- The way in on Flump's own sign-in page is a quiet link under the other choices.
- The marketing site's second button is beside "Get started" in the card that closes the home page. The hero keeps one button, because its dashboard has to start high enough on a phone. The button shows once `exampleView` and the areas Renting needs are open to everyone.

**Before `exampleView` is opened** the cookies page must list `flump_example`, and its entry in `NOT_LISTED` (`CookiesPage.test.tsx`) must go. That is legal text, so it needs the usual sign-off.

The session chose the ages (29 and 36, which the retirement pages need), one savings goal each (£4,000 and £7,000), 27 years left on the mortgage (what £800 a month takes to clear it), and retirement plans that stop work at 68 with targets of £20,000 and £24,000 a year and a forecast of the full new State Pension. The owner did not answer those one by one.
