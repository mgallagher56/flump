# Set-up with an AI app (24 December 2026)

The owner approved the drawings on 24 December 2026: a second way to set up, beside the questions, where a person's own AI app reads a file they keep and sends the figures to Flump. It is part of Flump Plus, it is also offered later on Home, and it stays off until he opens it. The rules below were set while building, not by the owner.

- **It has its own rollout switch, `aiSetUp`.** It is offered only while that switch, Connect AI, Imports and Flump Plus are all open to the person. With the switches unknown it is not offered, so nobody pays for an area that is off.
- **Where someone has got to is read from the server.** Plus, the parts AI can use, the connected app and the imports say which screen comes next, so a person can carry on from a phone to a computer. Only the app they picked is kept, for the visit.
- **Nobody skips "Before you start".** Someone who already has Plus and a connected app still sees where their file goes, on every new visit, until figures have come in.
- **Figures that have come in come first.** An open import shows before any other screen, on any device.
- **Every new sign-in from an AI app still needs approving.** The flow uses Connect AI's own approval and never remembers an app.
- **The last step asks only for what is not saved:** the salary, where tax is paid and age. In countries without UK rules it asks for monthly take-home pay in place of the first two. It saves only what was typed, so nothing from the file is cleared. All of them can be skipped.
- **A take-home budget line is added only if the file brought no income.** The rule is the same as for the questions.
- **The phone shows no price until "See plans" is pressed.** Asking the store for a price gives RevenueCat the person's Flump reference, and the privacy notice says that happens only when they choose to see the plans. The card says "Needs Flump Plus" in place of the drawn price.
- **A phone build that cannot sell Plus does not offer it** to someone without Plus, because store rules do not allow a link to the website's price.
- **The panels are sky, not the drawn violet.** Violet is kept for the orb (STYLE-GUIDE 2.7).
- **An approval stays on the sign-in it was opened for.** It gives the date of that sign-in, says when several wait, and says when the app will also see names and details.
- **Paying twice by mistake is guarded against.** A new payment page closes any the person left open. Checkout is refused while Stripe has a live subscription that Flump has not heard about yet. The refusal first brings Flump up to date from Stripe, so a lost payment message gives the person their Plus. If Plus still does not come, the page leads to Stripe, where they can cancel. A subscription already set to end does not stop a new checkout, as long as Flump could be brought up to date. An overdue subscription does not stop one either. Two limits are known: that overdue payment can still be taken later, and two checkouts started at the same moment can leave two payment pages open. The owner approved both rules for every checkout, whatever the switch says, on 24 December 2026.

Before the switch is opened:

- privacy notice 0.21 must be released. Its line on RevenueCat names the two buttons ("See plans" and "Restore purchases") and no screen, because the screens change. Before, it named Settings only.
- cookies page 0.11 must be released. It lists `flump_ai_set_up`, kept in the tab for the visit.

The owner opened the switch to testers on 25 December 2026, before either page was released. Testers counts as open for both, because the set-up runs for a real person. The owner was the only tester known that day, so nobody else was affected. No tester is added until both pages are released.

Before live payments open:

- both live Stripe portal configurations (`STRIPE_PORTAL_CONFIG_ID` and `STRIPE_PORTAL_FOR_TWO_CONFIG_ID`) must allow cancelling. A refused checkout sends the person there, so without it they have no way out. The test ones allow it, at the end of the period (checked on 24 December 2026).
- a Flump lookup key must never move to a new Stripe price while people pay the old one. Flump would no longer recognise their subscription.
