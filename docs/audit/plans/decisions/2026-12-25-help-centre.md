# Help centre and search in the apps (2026-12-25)

**Asked:** a help area people can search, with pictures of how to do things, on the site and perhaps in the apps, and a search for finding features. The plan is at https://claude.ai/artifact/5dksGWJ7hgVb6bXtHuRAUh.

**The owner's answers, 25 December 2026:**

- Where help is read: "Search and answers in the app". The site holds the full articles, and each app shows the short answer and links to them.
- "should we use the features map to also connect each help page with the feature so they are easy to track and keep up to date?" Yes: each article lists the sections of the map it explains.
- After the mock-ups: "looks good. let's start building".

**What follows (chosen by Claude):**

- One set of articles in `packages/copy/src/help/`, read by the site and both apps.
- Search runs on the device with MiniSearch, and what a person types is never sent anywhere. In a trial of 50 phrases it put the right page first 45 times with everyday words listed beside each page, and 22 to 33 times without. That is why each article has `words`.
- `scripts/check-help-articles.ts` compares the branch with the commit it left main at. A stored fingerprint for each article would clash between every two open PRs.
- A changed page `purpose` counts as a change to all its sections, because the purpose is where the map says how the page is used.
- Sections that had no article on 25 December 2026 are listed in the generated `help.md` and do not fail. New ones do.
- Bold words in a step are looked for in the strings of that app, with comments, screen reader names and test ids left out. This proves the words are in the app, and not that they are on the page the step names. A person or a reviewer reads that.
- Pictures are taken from the real app by the `help-pictures` journey, which uses each article's pages and controls in order, so a button that has gone or been renamed stops it. It does not prove every word of a step. It uses the end-to-end tests' made-up homeowner, not the example people, because in an example nothing can be saved and a bar covers the page.
- Each picture shows the whole width of the page with one part marked, in light and dark. `check-help-articles` refuses a missing picture, and one that no step shows.
- The site shows the pages only while the `helpCentre` switch is on for everyone, and an article only while its own area is. Turning the switch on needs a new build of the site, like the other switched pages.
- The mock-up's "Did this help?" with Yes and No is left out. Counting the answers would add to what the cookies page says is counted, which is the owner's to decide. The page asks "Still stuck?" with a link to Contact in its place.
- The claims check leaves the articles' steps to `check-help-articles`, because a step is an instruction. The help check looks for a step's **bold** words in the app and for a picture's files. It reads nothing else in them, so a step or picture description with a claim word (`HELP_STEP_CLAIM` in `scripts/lib/copy-claims.ts`: Flump, we, our, a figure, a regulator, security, free and the like) needs sorting like any other line. The answers need proof like any other line. Recording it found two that were wrong: pensions do not count towards net worth until switched on, and set-up does not let a person skip their pay.
- An independent Fable decider signed this part of the claims check with changes on 25 December 2026, all applied: the claim words, no exemption for the search words, and this wording. What the check cannot see is a step that says what the app does in plain words, such as "Each one saves as you go.", so the review of each batch of articles reads for those.

**Room for the help pages in every page's first load (26 December 2026):**

- The privacy page was 0.3 KB over its limit with the help pages' links and routes in it. Its own words are 15 KB of its 150, so the shared code was made lighter. The limit did not move.
- The build now keeps what every page loads round its own words, the header, the footer and their parts, in one file (`SITE_FRAME` in `apps/marketing/vite.config.ts`). It had been cut into several by what other pages happened to share, so an unrelated change could add 0.4 KB to every page. Name in it only what the header, the footer and their parts use, because anything named there loads on every page.
- The header reads the signed-in cookie from the browser's own cookie string (`isSessionInCookies`), so the site no longer loads the calculators' storage code. The pages with a fixed address are listed once, in `pageSet.ts`, and the routes are made from that list.
- Loading the privacy notice's list of past versions after the page was tried and dropped: it saved 0.9 KB of words and cost 0.7 KB of loading code.

**Search in the web app (chosen by Claude):**

- It is a round button in the top bar from the tablets' width, a Search button at the top of the All features grid on a phone, and Ctrl and K, or Command and K on a Mac. There is no single-key shortcut, because one would clash with typing and with speech control (WCAG 2.1.4). It shows only while `helpCentre` is on for the person.
- From 1024px to 1119px the bar's links leave no room for one more button beside Pause motion, so Search is hidden there (`navTight`). The All features grid has it at every width.
- The button is one more Tab stop in the header. `header-tab-stops.spec.ts` holds 17 with the switch off, so that number needs a decision when the tests turn the switch on.
- The window keeps one height, so the field does not move as the results change. The results and the answer each scroll.
- Help comes first, unless the words begin a page's name. Then the page does.
- Enter on a page opens it. Enter on a help answer moves into the answer, which on a phone takes the place of the results.
- The answer's last picture and the link to the full article come from the website, so they show only once `helpCentre` and the article's own area are on for everyone. The app asks `/app/public-areas` for that when the window opens. No word a person types is in any request. It is a plain request, because a router one that fails puts the error page in place of the page behind.
- In an example the search lists only the pages an example opens, and does not offer to send us the words. It is not shown there yet: `helpCentre` is not in `EXAMPLE_AREAS`.
- The pages last visited are not listed, unlike the phone. The web app would have to keep them between page loads.
