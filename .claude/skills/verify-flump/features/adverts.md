# Which advert brought somebody

Somebody who arrives on the website by one of our adverts' links is asked whether one cookie may remember which advert it was. When they sign up, the advert's name is saved with their account unless they said no. They can change their answer on the cookies page and in Settings. The owner sees counts for each advert.

## Sub-features

- `ad-ask` the card "Is our marketing working?" shows only after an advert's link, with Reject and Accept alike.
- `ad-answer` Accept keeps the name for 30 days. Reject keeps the word no. With no answer, nothing is kept and the links carry the name.
- `ad-change` the cookies page button takes the answer back.
- `ad-save` agreeing to the terms for the first time saves the name and ends the cookie.
- `ad-remove` Settings, "Privacy choices", names the advert and removes it.
- `ad-counts` Settings, General shows the owner accounts, finished set-ups and people paying now.

## How to get to it (user POV)

- Follow `<website>/?campaign=meta-budget-jan`. Only the names in `packages/product/src/adverts.ts` count.
- Website footer, "Cookies and storage", then "If you came from an advert".
- Settings, "Data and export", "Privacy choices".
- As the owner: Settings, "General", "Adverts".

## Driving it with verify-flump

Preconditions: `V up --no-seed --admin`, then `V drive adverts <run-id>`.

- **Ask.** `region` `Is our marketing working?` has buttons `Reject` and `Accept` of one size, and the link `More about this` to `/cookies#adverts`.
- **Answer.** The `flump_advert` cookie is absent, then `no` or the advert's name. Sign-up links go to `/signup?campaign=<name>` only while there is no answer.
- **Change.** Button `Don't remember which advert I came from` is pressed after a no.
- **Save.** `Agree and continue` on `/terms-acceptance` removes the cookie.
- **Counts.** `table` `What each advert brought` has one row for each advert.
- **Remove.** Button `Remove the advert's name`, then the text `Your account no longer holds the name of an advert.`

## Gotchas

- `/signup` leaves for WorkOS, which a local run does not have. The journey reads the address the button goes to, then signs in with `/login`.
- Only the first agreement saves a name. To run it again, delete the rows of `terms_acceptances` and `sign_up_adverts`, then wait 31 seconds.
