# Emails about a Flump Plus plan (26 December 2026)

The UK subscription rules in the Digital Markets, Competition and Consumers Act 2024 (sections 258 to 266 and Schedule 23) start on 1 January 2027. The owner asked for the reminders: "let's build this in now as well".

- **Which emails:** a reminder before some payments, a notice when a yearly plan renews, and a notice when somebody cancels. Only for plans paid for on the website. The App Store and Google Play run the plans they sell. Apple sends its own reminders. What Google sends was not confirmed.
- **When reminders go:** a yearly plan gets two before each renewal, 21 to 40 days and 7 to 14 days ahead. A monthly plan gets one before the last payment of each six months, 7 to 14 days ahead. The Act leaves the period to the seller, who must state it and leave reasonable time to cancel (section 259). Each goes on the first day of its period. If mail was down, a late one still goes until the day before, because late is better than never.
- **Refund at a yearly renewal:** the owner chose "Full refund" for somebody who cancels within 14 days. Refunds are made by hand in Stripe, as for a first payment.
- **Flump sends them, not Stripe:** Stripe's renewal email does not carry everything the Act lists, such as the previous amount and the least total.
- **No switch and no opt-out:** they are service emails the law asks for. They carry no promotion.
- **Stripe is asked just before each email,** so a plan that has changed is described as it now stands. `plus_emails` records each one, so nobody gets it twice. It holds no address.
- **Payment dates are counted in UTC,** as Stripe counts them, and only then turned into London days. A plan bought just after midnight in summer is billed on the UTC day before.
- **Cancelled soon after a yearly renewal:** the renewal notice still goes, because the person can still have the refund until the 14 days end.
- **No address is stored or logged.** A person being erased is skipped, under the same lock as other account work. A row stays open until the provider accepts the email, and each try uses the same retry key.
- **A rare repeat:** if the provider takes a renewal notice but its answer is lost, the next day's try can send it again with a later last day. The later day is the one to honour.
- **Undoing the migration** is refused while rows exist, because they prove that the emails were sent.
- **Not covered:** an account deleted while a plan runs gets no cancellation email, because the address goes with the account.
- **Where the parts sit:** the record is part of the shared server, with billing, because the Stripe webhook writes it. So every product built on that server has the table, erases it and exports it. Choosing the words and sending them is Flump's own (`modules/plus-emails`).
