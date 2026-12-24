# Phone terms screen (23 December 2026)

Asked by the owner while testing the Android app: the picture at the top does not fill its space,
people should not need the website to agree, and the download buttons are huge. The owner chose the
mock-up, "Build it as drawn".

What follows from it:

- The screen has no picture. Four still orbs sit over a page heading; they go at large text and on
  plain surfaces. They grow with the page up to a 560 point column: the owner's phone is about 600
  points across at its display size setting, where a fixed picture left half the width empty. The band is its own component (`OrbBand`), so other pages can share it.
- The terms of use and the privacy notice open in a sheet inside the app.
- Their words live once, in `packages/copy`. The website draws them and the backend serves them to
  the app. They are not bundled in the app, because an app installed long ago would show old words
  beside a new version number, and not shown in a web view, because the site is behind a password
  before launch.
- Nothing moves while the page opens: the orbs keep their room until the phone's settings are read (with Reduce
  transparency or high contrast on, the room then goes),
  and the way out comes with the form, or a row would slide under a finger near "Delete your account".
- Download, delete and sign out are rows of one card. The two files to download are rows too, here
  and in Settings.
- The links on the sign-in screen and in Settings still open the website.
- People who agreed before are asked to agree to the newest text (owner, 24 December 2026: "The newest
  terms"). They were asked about the version in force, whose words we do not keep, so from 25
  December the record would have named terms 0.2 while the page showed 0.8. They may agree a few
  weeks before those terms apply, and are asked once. When someone must agree has not changed.
  Someone who must only read a new privacy notice carries on under the terms they agreed to.
  When they agree before the terms start, the line above the button adds the day, on the phone and
  the website: "They apply from 12 January 2027." A new person does not see it: the terms apply to
  them when they create an account. The date is the version's own `effectiveFrom`.

Signed by `fable-decider` (an independent Fable decider, not the owner) on 23 December 2026:

- **The route opened before agreeing** (`GET user-profile/legal-documents/:document`). It returns only
  the public words of the two documents, needs a signed-in person, and nothing else joined the list.
- **The words did not change.** Both pages render the same HTML from the old and the new source, and
  the backend serves the same text. The versions stay at terms 0.8 and privacy notice 0.16.
- **The new words on the phone's terms screen, reading sheet and download rows.**
- **"They apply from [date]."** (24 December 2026) for people who agreed before; refused for a new
  person, for the reason above. Whether a new person is bound from the day they agree is question 9
  in `docs/legal/solicitor-questions.md`.
