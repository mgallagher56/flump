# Measuring which adverts bring people (26 December 2026)

The owner will run paid adverts. Offered three ways to link an advert to a sign-up, they chose to save the advert's name with the account and also remember it in the browser, and approved the words of the question and the first drafts of both legal pages. The wording check then asked for one more sentence on the question, that the name is saved with the account unless they reject, and the owner chose to add it.

- **An advert's link carries a name** (`flump.io/?campaign=meta-budget-jan`). Only the names in `ADVERTS` (`packages/product/src/adverts.ts`) count, so a link cannot put anything else into an account. The website and the server read the list when they are built, so a new name works from the next release: add it before its advert starts, in lower case with hyphens. Everyone who sees an advert gets the same name, so never list one made for a single person. Take none away while accounts still hold it or its link may still be pressed.
- **Only somebody who arrives by such a link is asked.** "Reject" and "Accept" look the same. Accept keeps one cookie, `flump_advert`, for 30 days. Reject keeps only the word "no", for six months. With no answer the name stays in the links they press and nothing is kept in the browser, and the name is still saved if they create an account.
- **The name is saved once**, when somebody first agrees to the terms. An account that was there before is left alone. Nothing is saved after a "Reject", or when the browser asks sites not to track.
- **It must never reach a cookie without a yes.** The sign-in step's cookie holds the page to return to, so the name is taken off it there and stays in the address.
- **People can change their mind:** on the cookies page, and in Settings under "Privacy choices".
- **The owner sees counts only**, in Settings, Security: accounts, finished set-ups and people paying now for each advert.
- **Adverts must link to the website**, never straight to the app's sign-up page, because only the website asks. None may start before this is released.
- **Not counted:** somebody from an advert who presses "Sign in" rather than "Get started" and makes an account there. The "Sign in" page does not read the name.
- **Not used:** Google's and Meta's own tracking code, and the visit counter, which the law allows only for statistics about the site.
