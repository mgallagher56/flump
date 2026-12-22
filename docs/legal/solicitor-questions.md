# Questions for the solicitor: the one index

> Agent-drafted on 22 December 2026 at the owner's request. Not legal advice. None of these questions has been answered.

Flump plans one fixed-fee solicitor engagement at launch (DECISIONS round 3 item 15, E29b). The questions for it were written as each feature was built, so they sit in several documents. This page lists every place, says what each holds, and carries the questions that had no home yet. The documents below stay the source for their own questions. When a question is added anywhere, add or update its row here in the same pull request.

## Where the questions are

| Subject                                                                                                          | Document                                                                                                          | Questions                                                                                                         |
| ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Regulation: bank data, guidance against advice, promotions, AI connections, status claims, planning and benefits | [`fca-perimeter-brief.md`](./fca-perimeter-brief.md), section 5                                                   | 20, with the facts the solicitor needs in sections 1 to 4                                                         |
| The advice rules R1 to R8                                                                                        | [`advice-boundary-policy.md`](../compliance/advice-boundary-policy.md), "Open points for the owner and solicitor" | 6                                                                                                                 |
| Terms of use and consumer law                                                                                    | [`legal-pages-review.md`](./legal-pages-review.md), "For a solicitor before public launch"                        | 4 from the terms acceptance review (accepted by the owner for the beta only), then the earlier items              |
| Privacy: legitimate interests, client details, counting visits, the number of children, reminder and news emails | [`legal-pages-review.md`](./legal-pages-review.md), "For a solicitor before public launch"                        | 6                                                                                                                 |
| Households                                                                                                       | [`legal-pages-review.md`](./legal-pages-review.md), "E34 households"                                              | 14                                                                                                                |
| AI connections: roles, lawful basis, transfers, audit retention                                                  | [`dpia-mcp.md`](./dpia-mcp.md), sections 3 to 5 and "Open questions for the solicitor"                            | 6                                                                                                                 |
| In-app AI questions: lawful bases, Anthropic's retention                                                         | [`dpia-ask.md`](./dpia-ask.md), section 5, items 2 and 3                                                          | 2                                                                                                                 |
| Reading receipts with AI: lawful bases, Article 9                                                                | [`dpia-receipts.md`](./dpia-receipts.md), section 4, item 2                                                       | 1                                                                                                                 |
| Lawful bases and the controller and processor split for client details                                           | [`ropa.md`](./ropa.md), owner step 8                                                                              | 1                                                                                                                 |
| How long monthly history is kept                                                                                 | [`data-map.md`](./data-map.md)                                                                                    | 1                                                                                                                 |
| Terms for beta users when charging starts                                                                        | [`entitlements-design.md`](../launch/entitlements-design.md)                                                      | 1                                                                                                                 |
| Footer identity                                                                                                  | [`E24-plan.md`](../audit/plans/E24-plan.md), D5                                                                   | 1. Flump Tech Ltd was registered on 22 December 2026, so this is now a check of the wording, not a choice of form |

## Questions with no other home

Added 22 December 2026.

1. **Charging.** Flump Plus is sold monthly and annually on the web and through the App Store and Google Play. Which information, cancellation and renewal reminder duties apply, including under the Digital Markets, Competition and Consumers Act 2024's subscription rules and from what date? Do the terms and the purchase screens meet them?
2. **Insurance.** Professional indemnity and cyber insurance are to be in place by the first payment or the first user who is not a friend (DECISIONS round 3 item 16). Is any cover a condition of what Flump says or does?
3. **Countries outside the UK.** No country opens until it has an entry in the advice-boundary policy. For Ireland, the first: what does Irish law ask of a guidance service, of the privacy notice (including an EU representative under Article 27) and of prices and VAT?

4. **Date reminders.** The phone app is being built to remind a person before a date they saved, such as a fixed mortgage rate ending or a tax payment date, with the same starting time, one month before, planned for every kind of reminder. Does a reminder raise any advice issue, and what liability arises if one is late or does not arrive?
5. **Figures on the home screen (built, closed).** The phone app can show figures the person picks, and by a further switch a client's name, on the home screen. The phone keeps them outside Flump's encrypted storage and, on iPhone, in its backups. Is the switch's wording enough for an informed choice? Does showing a client's name there fit Flump's role as processor for client details and the terms' client details section? Are the two sentences planned for the security page and privacy notice enough?

## Before this goes to the solicitor

- Re-read each source document: line references and versions drift.
- Charging is one of the triggers for a separate written FCA opinion (DECISIONS round 4). Ask the solicitor whether the fixed fee covers the perimeter now that Flump Plus is sold.
- The owner attaches the FCA Innovation Hub enquiry and any reply (`fca-perimeter-brief.md`, section 6).
- The launch checklist item "Solicitor has reviewed the terms, privacy notice and DPIAs and answered the launch questions" (`docs/launch/readiness.json`) is attested by the owner only when every row above has an answer or a recorded decision to go ahead without one.
