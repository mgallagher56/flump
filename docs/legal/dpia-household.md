# DPIA: households and shared finances (E34, slices C3 to C5)

> **v0.2, written by an AI model, not legal advice. Approved by the owner on 24 December 2026 (sections 0 to 11); no solicitor has reviewed it.**
>
> This document was written on 25 November 2026 by Claude Fable (an AI model) from the plan [`E34-shared-finances-research.md`](../audit/plans/E34-shared-finances-research.md), [`data-map.md`](./data-map.md), [`ropa.md`](./ropa.md) and the legislation listed in section 13. No solicitor or specialist charity has reviewed any of it. The owner has approved sections 0 to 11 and addenda 12A to 12F (section 12). A separate AI reviewer read it; its verdict is in section 12 and is not a legal opinion. **v0.1 was written from the plan, not from code. v0.2 (23 December 2026) corrects sections 0 to 11 to what is built, and records the owner's answers to six of the seven decisions in section 11.** On 25 November 2026 the owner chose "Build it gated now": the feature is built behind a switch that is off by default, and only the owner turns it on (section 10). Nobody has used it.

Wording edit, 23 December 2026: law references moved out at the owner's request, and nothing decided here changed, addenda 12A and 12B included. The laws behind it are listed in [`solicitor-questions.md`](./solicitor-questions.md), "The law behind the privacy assessments".

Decisions: H1 to H4, H6 and H7 answered by the owner on 22 December 2026, and H5 on 24 December 2026 (section 11).

## 0. Status and how to read this

| Item                    | State                                                                                                                                  |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Prepared                | 2026-11-25, AI draft; corrected against the code 2026-12-23                                                                            |
| Owner sign-off          | Sections 0 to 11: approved on 24 December 2026. Addenda 12A and 12B: on 22 December 2026. 12C to 12F: on 24 December 2026 (section 12) |
| Solicitor review        | Not done. Questions are in [`legal-pages-review.md`](./legal-pages-review.md), "E34 households"                                        |
| Specialist charity view | None. The owner decided on 23 December 2026 not to ask for one (section 10)                                                            |
| Evidence base           | The code behind the off switch, checked on 22 and 23 December 2026. Files are named by path, without line numbers, because lines move  |

What people can use today (slice C1): one person can mark an account, a debt or a budget entry as joint and record their own share. No second person is identified, linked or invited (`data-map.md`, "Joint items" row). Slice C2 is engine functions only and stores nothing. This DPIA covers what changes when a second person can join: C3 (household, invitation, leaving, "What I share") and C4 (sharing account by account and the "Me / Household" switch). Retirement for two, the income comparison and later slices each have an addendum after section 12. Section 7 covers a partner's AI connection (C7) because the plan asks this DPIA to settle the rule before anything is built.

**As built (23 December 2026).** Everything here sits behind a two-key switch: `HOUSEHOLD_ENABLED` is off unless set to exactly true, and production and Railway refuse to boot with it on until `HOUSEHOLD_LAUNCH_CONDITIONS_MET` in `apps/backend/src/config/household-gate.ts` is true. The owner decided on 25 December 2026 to set both ([decision](../audit/plans/decisions/2026-12-25-households-open.md)). What differs from the plan this document was first written from:

- **Every account has one owner.** The other member can look at an account that is shared, and nothing more. Nobody can edit, delete or receive a copy of the other person's account.
- **Only accounts are shared, one by one**, each off until its owner turns it on. That includes debts, mortgages and pensions. The first version's switch that shared every account marked joint at once, and the summary it fed, are removed (owner, 22 December 2026).
- **Sharing an account shares it from that month on.** Its monthly balances from before the month it was shared stay private unless its owner turns on "Include past balances" for that account (owner, 23 December 2026).
- **Starting to share needs a recent sign-in.** Making an invitation, joining, and turning any sharing choice on need a sign-in from the last 15 minutes. Stopping, cancelling and leaving never ask (owner, 23 December 2026).
- **The phone app is always locked**, for everyone, with no way to switch it off (owner, 23 December 2026). It opens with a PIN of Flump's own, or the phone's face or fingerprint check for someone who turned that on ([owner, 25 December 2026](../audit/plans/decisions/2026-12-25-app-pin.md); before, the phone's own passcode opened it).
- An invitation link lasts 48 hours. There is no household name. A member sees the other member's first name from that person's own profile.
- Both people can leave, or stop sharing an account, on the website or the phone. Choosing to share an account is on the website.
- There is no help line on any screen (owner, 22 December 2026: "let's avoid writing anything about economic abuse for now").

The words "settled for this draft" mean the position this draft takes so that the build has one answer. Each is the AI drafter's reading of the law, open to the solicitor.

## 1. Screening: is a DPIA needed?

An assessment is needed before any use of data that is likely to put people at high risk. The ICO's page "When do we need to do a DPIA?" (read 25 November 2026; the ICO says the page is under review) lists triggers and says a combination of two criteria indicates the need.

| Criterion                                               | Applies? | Why                                                                                                         |
| ------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------- |
| Financial data, or data people consider highly personal | Yes      | Balances, debts, income-related budget lines, mortgage and savings, now shown to a second person            |
| Data concerning vulnerable data subjects                | Yes      | Some users will be subject to economic abuse. Flump cannot tell which                                       |
| Risk of physical harm (ICO list, item 10)               | Yes      | A wrong disclosure to a partner, or a message that tells a partner someone left, could put a person at risk |
| Matching or combining datasets                          | Yes      | Two people's records are combined into one household view                                                   |
| New technology or novel application                     | Partly   | Sharing is common in finance apps; per-item sharing with unannounced leaving is less so                     |
| Large scale                                             | No       | A closed beta of invited people                                                                             |

**Record:** a DPIA is needed. Four criteria apply. Whether it is strictly mandatory is a question for the solicitor, and does not change what this draft does.

## 2. Description of the processing

### 2.1 Purpose

To let two people who share some of their finances see joint and chosen items together, while each keeps their own login, their own data and their own figures. Tax is always worked out per person.

### 2.2 Data subjects

| Who                                    | Notes                                                                                                                                                    |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Member A and member B                  | Two adults, each with their own Flump account. Each is a data subject in their own right. A household has two people (CD5)                               |
| An invited person who has not accepted | Flump holds nothing about them until they sign in and open the link. The inviter passes the link on themselves; Flump is not given their name or address |
| A partner who never joins              | Unchanged from today: only what a user types into a name or a note (`data-map.md`, "Joint items" row)                                                    |

### 2.3 What Flump newly stores

| Data                                                               | Where                       | Notes                                                                                                                              |
| ------------------------------------------------------------------ | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| A household: an id and when it was made                            | `households`                | No name and no owner. Holds no one's accounts. The retirement target and the last income comparison are in addenda 12A and 12B     |
| Membership: which two accounts are linked, and when                | `household_members`         | The link itself is personal data of both: it records that two people have a financial relationship                                 |
| An invitation: a single-use code, stored as a hash, and its expiry | `household_invitations`     | Expires after 48 hours. No email address, no name, no figures (G8, CD3)                                                            |
| Which of their own accounts a person shares                        | `household_shared_accounts` | One row for each shared account; no row means not shared (G2). Also the month sharing began and whether past balances are included |
| Joining and leaving                                                | `audit_events`              | On that person's own trail only. See below                                                                                         |

A partner's AI connection setting (C7) is not built, and no household data reaches any AI connection.

Not stored, by design: a log of who signed in when, an edit history by person, who is "behind" on a check-in, any record of using the help line link, any reason for leaving (G4, G5, G10).

**The audit trail.** Flump has a sensitive-action audit trail (`audit_events` in `data-map.md`: action, actor, target id, no amounts or names, kept 13 months, exported to the person it is about). Decided by the owner (section 11, H6): turning sharing on or off is **not** written. Joining and leaving **are** written (`household.joined`, `household.left`), on the trail of the person who did it only, with no identifier of the other member or the household (`apps/backend/src/modules/household/household.service.ts`). The person who made the link did not act when it was accepted, so nothing is written for them; nor is anything written for the person left behind when the other leaves. Deleting an account writes only the account deletion. The cost of writing so little: after a complaint or a leak there is no record of what was shared with whom, or when.

**An existing "joint" marker is not a share.** Since C1 a person can mark an item as joint without anyone else being involved, and the other holder may be a parent, a friend or a former partner, not the person they later form a household with. The plan's wording ("a joint item gives the other member edit rights while both are members") would show every such item to the new member on joining, with no switch, which breaks G2 and G8. Decided by the owner (section 11, H7): **joining shares nothing, joint items included.** An account marked joint is shared like any other: only when its owner turns on its own switch.

### 2.4 Who sees what

- **Me view:** my items and my share of joint items. As today.
- **Household view:** the accounts each member has chosen to share: name, type (and its kind, such as a cash ISA), whole balance, whether it is joint, whether it is marked as a child's money, the currency it is held in when that differs (12E), who added it and its monthly balances from the month it was shared (earlier ones too if its owner includes them), with the household's net worth over them. Each joint account counts in that net worth at its owner's share, so someone who knows the whole balance may work out what share the other person recorded. Pensions sit side by side and are never merged. There is no view of the other person alone. Closing an account ends its share at once: the other member no longer sees it or its past months, and is not told. Reopening it does not share it again.
- **Never visible to the other member:** an unshared item, its existence, a count of unshared items, or a total that reveals one (G3).
- **That the two currencies differ.** Two people who use different currencies can share a household (owner, 22 December 2026). Neither the invitation page nor joining says anything about currency. After joining, both see that the currencies differ, and section 12E covers what that shows.
- **Editing:** an account's owner only. The other member can only look.
- **Flump staff:** the owner is the only person with database access. Unchanged.
- **Processors:** Railway (hosting), WorkOS (sign-in), Sentry (errors), as in `ropa.md`. No new processor. WorkOS holds no household data: Flump stores its own invitation (CD3).

### 2.5 Flows

1. **Invite.** A makes a link. The household itself exists only once B accepts. A passes it on outside Flump. Flump sends nothing.
2. **Join.** B signs in with their own account and sees a screen saying that joining shares nothing, that either person can stop sharing or leave at any time and Flump does not tell the other, and to accept only a link given to them directly. They accept or close the page. During the closed beta B must also have beta access. The screen does not say who made the link: showing a name would show it to whoever holds the link. Once B accepts, each sees the other's first name. Whether B should see a name before accepting is not settled.
3. **Share.** Each person turns sharing on, account by account, on a "What I share" screen on the website. It needs a sign-in from the last 15 minutes. An account's balances from before that month stay private unless a second switch includes them.
4. **Stop sharing.** The owner turns it off, on the website or the phone, without being asked to sign in again. The account, with its past balances, leaves the other person's view at once. No message is sent.
5. **Leave.** Either person leaves from Settings, on the website or the phone, alone, with no approval step and no message to the other (CD6). The household closes and both people's sharing choices go with it. Each person's accounts were always their own, so nothing is copied, moved or lost (G7).
6. **Delete account.** The same path as leaving, then the account deletion that exists today.

### 2.6 Necessity, proportionality and transfers

- **Why the one-person joint marker (C1) is not enough.** C1 gives one person correct figures for their share. It cannot give two people one view of the same joint item, a shared budget or a shared check-in, so each must keep a separate copy that drifts apart. That is the purpose in 2.1 and it needs a link between two accounts.
- **Alternatives rejected** (plan section 4): full mutual visibility, which shares everything and fails G2, G3 and G5; a shared login, which fails G1; and a summary of totals only, which cannot carry a shared budget.
- **Kept to what the purpose needs:** two people only; nothing shared by default; no activity data; no email address or name collected for an invitation; no new processor; membership deleted on leaving.
- **Not building it is a real option.** The plan says stopping at C1 is defensible. This DPIA does not assume the feature must ship.
- **International transfers:** unchanged. No new recipient or processor; see `ropa.md`.

## 3. Roles

**Settled for this draft:**

- **Flump is the controller for both members**, separately, for all processing in the app. It decides the purposes and the means.
- **The two members are not joint controllers with Flump or with each other.** That applies only to those who decide together why and how data is used. A member decides what to share, but not how Flump processes it.
- **A member is not a controller of the other's shared items.** A person looking at their partner's balance in a household view does so purely for personal or household reasons, so data protection law does not apply to that person. The exemption is the member's, not Flump's: Flump stays fully responsible for showing the data.
- **No processor relationship arises between members.** This differs from invoicing client details, where the user is the controller and Flump the processor (`legal-pages-review.md`).

For the solicitor: whether the household exemption holds for every use a member might make, for example a self-employed member's business items.

## 4. Lawful basis

For the solicitor to confirm. This draft's working position:

| Processing                                                   | Working basis                                              | Note                                                                                                                                      |
| ------------------------------------------------------------ | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Storing the household, membership and sharing choices        | Contract with each member                                  | Each member asked for the feature                                                                                                         |
| Showing A's shared item to B                                 | Contract with A                                            | A asked Flump to show it. B needs no basis of their own (section 3)                                                                       |
| Holding a joint item entered by A that is also B's data      | Contract with A; legitimate interests for B before B joins | The position today for any partner detail a single user enters. A legitimate interests assessment is owed (already on the solicitor list) |
| Sending a member's shared items to the other's AI connection | Open, as in `dpia-mcp.md` section 4                        | Whatever basis the solicitor chooses there applies, with the item owner's opt-in on top                                                   |

**Consent is not relied on, and is not treated as a safety control.** A person under pressure can be made to tap "share". A consent that may not be freely given protects nobody, so the controls in section 9 are built to work even when sharing was demanded: the default is off, leaving is instant and silent, and nothing shows what is held back.

**Special category data.** Flump asks for none. A household link shows that two people have a relationship, and could, with names, suggest a person's sexual orientation. Flump stores no gender and makes no such inference. Free text (item names, notes) can carry anything a person types. For the solicitor: whether the link itself needs one of the extra conditions for sensitive data.

## 5. The data protection points the plan asked this DPIA to settle

### 5.1 A joint item is the personal data of both people

A joint mortgage balance says something about each borrower. As built:

- **A joint account belongs to the person who entered it**, in a household or not. If both people entered it, there are two records, one each. The household view shows both, and says that an account both have added appears twice.
- **Each member's access, portability and export** cover their own records. An account the other person entered is not in a member's export, even while it is shared (section 5.2). For the solicitor: whether a joint holder has a right of access to the other person's record of their joint account.
- **Erasure by one member cannot remove the other's records.** Nothing is held jointly, so each person's erasure request is met in full against rows that are theirs alone, and no copy has to be made for anyone.
- **If a later version lets two people edit one item**, a person who deletes or leaves must not take the other's record with them: the other keeps a copy, with its history (owner, section 11, H1). Nothing that needs this is built.

### 5.2 Access requests and the other person

A person's right to a copy of their data must not harm the rights of others. Flump may hold back information about another person who can be identified, unless that person agrees or it is reasonable to give it without their agreement (the "other person" rule). Settled for this draft:

| A member asks for                                                  | Answer                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Their own items, joint ones they entered included                  | Given, in the export                                                                                                                                                                                                                                                                                                                                                                                                     |
| The other member's shared items (which they could see on screen)   | **Not given.** They are the other person's data. Seeing an account while it is shared is not a right to a permanent copy                                                                                                                                                                                                                                                                                                 |
| What the other member has not shared, or how many items            | **Not given, and not confirmed or denied.** The reply must not reveal that unshared items exist (G3)                                                                                                                                                                                                                                                                                                                     |
| When the other member joined, left, signed in or changed something | **Not given.** Flump keeps no feed of activity (G4). One date is shared: a household starts when the invited person accepts, so both membership rows hold that date and each person's own export says when they joined. When the other person left, signed in or changed something is on that person's own audit trail only (section 2.3), and is their data, not the requester's. The "other person" rule is the ground |
| Whether the other member turned on AI access                       | **Not given**                                                                                                                                                                                                                                                                                                                                                                                                            |

These are working positions, not flat rules. The "other person" rule is a test of what is reasonable in all the circumstances, applied request by request. A member's own joining and leaving dates are their own data and are given to them. A request by one member about the other is the case where a wrong answer can do the most harm, and a request can itself be used to probe a partner. The rule for the owner, who answers requests by hand: when in doubt, send the standard export and nothing else, and ask the solicitor before sending anything about the household.

### 5.3 Partner details a single user already enters

Today one person may record a joint mortgage, and so their partner's liability, without the partner knowing. `data-map.md` and `ropa.md` record this ("Joint items" rows). A household makes the same item visible to the partner, which is better for the partner. Whether a partner who never joins is owed a privacy notice of their own is on the solicitor list. Both documents have rows for the household, the membership link, the invitation and the sharing choices.

### 5.4 Export and deletion

- **Export** (`apps/backend/src/modules/privacy/account-export.service.ts`): a person's own records, and notes saying whether they are in a household, since when, their own sharing choices and which of their own accounts they share. Never the other member's shared accounts, never a field that says which of them exist.
- **Deletion** (`apps/backend/src/modules/privacy/account-deletion.service.ts`): removes the person and their records, and closes the household by the same function as leaving (`apps/backend/src/modules/privacy/household-leave.ts`). The remaining member's records are untouched. No message is sent to them.
- **Registry.** Every table and column is in `USER_DATA_REGISTRY` (`apps/backend/src/product/user-data-registry.ts`) and `docs/system/value-map.yaml` so the tests that tie export and deletion to the schema cover them.

### 5.5 Leaving without telling the other person, and transparency

Flump tells nobody when a member leaves or stops sharing (CD6, G5). This is a deliberate limit on what the remaining member is told about processing that affects their view. Settled for this draft:

- It is fair because **both people are told in advance.** The joining screen says, before anyone joins, that either person can stop sharing or leave at any time and that Flump does not tell the other (`apps/web/app/routes/household.join._index.tsx`). The person who makes the link reads the same line beside the button that makes it. The privacy notice must say it too before the switch is turned on (section 10, item 5).
- The remaining member loses no data of their own. Only the other person's items leave their view.
- **Silent is not invisible.** The remaining member will see that items have gone, or that the "Me / Household" switch has gone, the next time they look. This draft does not claim otherwise and the product must never say "they will not know". Whether a slower or softer disappearance would be safer is not settled, and no specialist has been asked.

### 5.6 Retention (accepted by the owner, section 11, H2)

| Data                           | Retention                                                                                      | Why                                                                                                                                                                           |
| ------------------------------ | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An unused invitation           | Deleted when used or cancelled; purged after it expires at 48 hours by the daily retention job | Nothing to keep                                                                                                                                                               |
| A used invitation              | Deleted on acceptance                                                                          | The membership row replaces it                                                                                                                                                |
| Membership                     | While the person is a member. **Deleted, not marked ended, when they leave**                   | A kept "former member" row would record a past relationship for no purpose. The audit trail of a person who joined or left holds that event for 13 months, naming nobody else |
| The household row              | Deleted when either member leaves                                                              | A household of one is not a household                                                                                                                                         |
| Sharing choices, both people's | Deleted when either leaves                                                                     | So re-joining any household starts from nothing shared (G2)                                                                                                                   |
| Each person's own accounts     | As their other data: until they delete them or their account                                   | G7                                                                                                                                                                            |
| Backups                        | As the privacy notice says: a limited period, to be stated once scheduled backups run          | A deleted membership can stay in a backup until it expires                                                                                                                    |

A restore from backup after someone has left could bring a membership, and what was shared, back. The restore runbook closes every household before Flump is opened again after a restore (`docs/runbooks/backup-restore.md`, section 4), and the older deploy runbook's restore steps point to it.

## 6. Security of the sharing rule

One wrong visibility rule shows one person's finances to another. Controls, as built:

- One function for each kind of shared data decides whose rows may be read, and rechecks membership, sharing and ownership in the same statement (`apps/backend/src/modules/household/household-visibility.ts`), with tests against a real database (`apps/backend/test/authz/authz.household.spec.ts`). No route lets one member write to the other's records.
- A backend law stops any code outside the household module and the privacy services from reading who is in a household (`scripts/backend-laws/check-household-members.ts`).
- Household totals are worked out only from accounts the viewer may read, so a total cannot leak an unshared one (G3).
- Error reports and logs carry ids and error classes, never another member's figures or names.
- Notifications, on web or mobile, never carry the other person's activity or any figure.

A leak between members is a personal data breach. The owner must assess it for an ICO report within 72 hours and for telling the affected person. Telling one member about a breach that showed their data to the other needs care, and is a question for the solicitor.

## 7. What a partner's AI connection can reach

`dpia-mcp.md` covers the AI connection for one person. For a household:

- **Before C7, and by default after it:** a member's token reads only that member's own items. The other member's shared items never reach it (G9).
- **With C7:** a token's owner may ask for a `household` scope. It then reads only the items of the other member whose owner has switched on "let shared items reach my partner's AI connection". That switch is the item owner's, is off by default, and can be turned off at any time.
- **What cannot be undone:** data already sent to an AI client stays with that client and its provider (`dpia-mcp.md` section 2.5). Turning the switch off stops later reads only. The switch's own wording must say so.
- **As built, C7 does not exist.** An AI connection reads only its owner's own records and knows nothing of households.
- **A joint item the other member entered never reaches my AI connection** without that member opting in (owner, section 11, H3). The plan's page table, which says a token "reads my data and joint items", is overruled on this point. `dpia-mcp.md` must be updated when C7 is planned.

## 8. Rights of each person, in summary

| Right                  | A member's own records, joint accounts they entered included | The other member's shared accounts |
| ---------------------- | ------------------------------------------------------------ | ---------------------------------- |
| Access                 | Yes                                                          | No (section 5.2)                   |
| Rectification          | Yes, by editing                                              | No; they can ask the owner         |
| Erasure                | Yes. The other member's records are untouched                | No                                 |
| Portability            | Yes                                                          | No                                 |
| Objection, restriction | By hand, through the contact route, as today                 |                                    |

## 9. Risks and controls

Likelihood and severity are the AI drafter's estimate on a low, medium, high scale, for the owner to challenge. Controls were checked against the code on 22 and 23 December 2026, except where a row says otherwise. "Residual" is the risk left once the control works as designed.

| #   | Risk                                                                                                       | Likelihood | Severity | Control                                                                                                                                                                           | Residual                                                                                                                                                                                                                     |
| --- | ---------------------------------------------------------------------------------------------------------- | ---------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| H1  | One person holds all access: sets up or controls the other's account                                       | Medium     | High     | **G1** own login each; no shared login; no way to create an account for someone else                                                                                              | Medium. Flump cannot stop someone knowing or demanding a password                                                                                                                                                            |
| H2  | Sharing happens by default and becomes a way to watch a partner                                            | Low        | High     | **G2** nothing shared by default; account by account; only the owner can share. No switch shares several accounts at once                                                         | Low                                                                                                                                                                                                                          |
| H3  | The other person learns that unshared items exist and presses to see them                                  | Medium     | High     | **G3** no counts, placeholders or revealing totals; access requests neither confirm nor deny (5.2)                                                                                | Medium. A partner who knows of an account from elsewhere can see it is absent                                                                                                                                                |
| H4  | The feature is used to monitor: sign-in times, edits, alerts                                               | Low        | High     | **G4** no activity feed, no edit history by person, no alerts about the other person                                                                                              | Low. A changed balance on a shared account is visible, without a name or time                                                                                                                                                |
| H5  | A person cannot get out, or leaving triggers a message that prompts retaliation                            | Low        | High     | **G5** stop sharing or leave at once, alone; Flump sends nothing. Both work on the website and the phone, and never ask for a fresh sign-in                                       | Medium. The change is visible when the other person next looks (5.5)                                                                                                                                                         |
| H6  | One member locks the other out, deletes their data or changes their settings                               | Low        | High     | **G6** equal members; no administrator; nobody can remove the other's data or end their account                                                                                   | Low                                                                                                                                                                                                                          |
| H7  | Leaving costs a person their records                                                                       | Low        | Medium   | **G7** each person's accounts are their own throughout, so leaving changes none of them                                                                                           | Low                                                                                                                                                                                                                          |
| H8  | Joining is coerced or uninformed; an invitation leaks figures                                              | Medium     | High     | **G8** the invitation carries no figures; the join screen says exactly what joining shares (nothing at first); an unanswered invitation just expires                              | Medium. Flump cannot tell a willing join from a demanded one                                                                                                                                                                 |
| H9  | A person's items reach a third party through the partner's AI connection                                   | Low        | High     | **G9** nothing of a household reaches any AI connection; if C7 is built, off by default and the item owner's switch (section 7)                                                   | Low today. Medium if C7 is built and switched on: sent data cannot be recalled                                                                                                                                               |
| H10 | A person subject to economic abuse finds no route to help, or the route itself exposes them                | Medium     | High     | **None.** The help line (G10) was removed by the owner on 22 December 2026 and nothing replaces it. The owner confirmed on 23 December 2026 that none is needed to open           | **Not reduced**                                                                                                                                                                                                              |
| H11 | One member edits or deletes a joint item and the other loses a record they rely on                         | Low        | Medium   | Does not arise: only an account's owner can edit or delete it. If shared editing is built, the other member keeps a copy (H1)                                                     | Low                                                                                                                                                                                                                          |
| H12 | A wrong visibility rule shows one member's unshared data to the other                                      | Low        | High     | Section 6: one function per kind of shared data, tests against a real database, a law on who may read membership, totals from readable accounts only                              | Low to medium. The code is public and has one developer                                                                                                                                                                      |
| H13 | The owner answers an access request with the other person's data                                           | Low        | High     | Section 5.2 table; export is the standard answer; solicitor before anything else                                                                                                  | Low                                                                                                                                                                                                                          |
| H14 | A person with the other's unlocked phone sees everything, including the "What I share" screen              | Medium     | High     | The phone app is always locked, by Flump's own PIN or the phone's face or fingerprint check. Making a link, joining and starting to share need a sign-in from the last 15 minutes | Medium. Someone who knows the PIN, who can add their own face or fingerprint to the phone, who can sign in as the person with the email or saved passwords on it, or finds the website left signed in, still sees everything |
| H15 | A backup restore brings back a membership or sharing choice that was ended                                 | Low        | High     | Restore runbook step that closes every household (5.6). Not yet practised in a drill                                                                                              | Low                                                                                                                                                                                                                          |
| H16 | The household link reveals more than a member wants (relationship, orientation)                            | Low        | Medium   | The link is seen only by the two members and the owner; no gender stored; there is no household name                                                                              | Low                                                                                                                                                                                                                          |
| H17 | Coerced sharing: a person is made to share everything                                                      | Medium     | High     | No technical control removes this. G2 to G5 make refusing and undoing quiet, stopping works from the phone, and the past is not shared unless included. There is no help line     | **High for the people it affects.** This is the plan's own strongest argument against the feature                                                                                                                            |
| H18 | Joining exposes items a person marked "joint" before the household existed, perhaps held with someone else | Medium     | High     | Joining shares nothing, joint accounts included; each account has its own switch (section 2.3)                                                                                    | Low                                                                                                                                                                                                                          |
| H19 | Free text (a shared account's name) is used to send unwanted messages to the other member                  | Low        | Medium   | Only the owner can name an account, and sharing it can be stopped only by them. No other control                                                                                  | Medium                                                                                                                                                                                                                       |
| H20 | After someone leaves, the other person invites them again and again                                        | Low        | Medium   | An invitation is only a link the inviter sends themselves; Flump shows the invited person nothing until they open it                                                              | Low inside Flump; the pressure happens outside it                                                                                                                                                                            |
| H21 | Nothing is logged, so a complaint or a leak between members cannot be investigated                         | Medium     | Medium   | Section 2.3: joining and leaving on the trail of the person who did it (H6)                                                                                                       | Medium. Accepted as the price of G4                                                                                                                                                                                          |
| H22 | Sharing an account shows more of the past than its owner expects                                           | Medium     | Medium   | Only balances from the month of sharing on are shared. Earlier ones need a second switch, off at first and off again each time sharing starts                                     | Low                                                                                                                                                                                                                          |

## 10. What must exist before the switch is turned on

1. Not a condition: a specialist charity's view (CD7). The owner dropped it on 23 December 2026 ("let's not do the charity review"; [decision](../audit/plans/decisions/2026-12-23-household-launch-conditions.md)). So nobody who works with people in this position has checked the controls in section 9, and the open questions stay open: H10, H14, H17 and H19, section 5.5, and whether the join page should show a name (section 2.5).
2. Not a condition: help line wording (CD10). The owner removed the line on 22 December 2026 and, asked on 23 December 2026 whether households may open without one, answered "Yes, no help line needed". So Flump offers no route to help on any screen (H10, H17).
3. Not a condition: the solicitor's answers to the E34 questions. The owner chose on 22 December 2026 to open without waiting for them (H4); the page the owner answered from recommended waiting. That answer was given while the charity review was still planned. The questions stay on the list in `legal-pages-review.md`, and an answer that arrives later may mean a change or turning the switch off.
4. The owner's decisions in section 11. Done on 24 December 2026. Addenda 12C to 12F, which the same switch opens, were approved the same day.
5. Privacy notice and terms updated for households (two data subjects, what the other person can see, silent leaving, the access request limits in 5.2), with a version bump and a review round.
6. `data-map.md`, `ropa.md`, `USER_DATA_REGISTRY` and the value map kept in step with what is built. Done to 23 December 2026.
7. The backup restore runbook step (5.6). Written 23 December 2026; not yet practised.
8. This document re-checked against the code (done 23 December 2026, to be repeated for anything built after it) and signed (24 December 2026).
9. The public cookies page lists the household invitation cookie `flump_household_invite`, and the privacy notice covers it (item 5). The cookie's not-listed entry in `apps/marketing/src/pages/CookiesPage/CookiesPage.test.tsx` is removed in the same change.

## 11. Decisions for the owner

The owner answered H1 to H4, H6 and H7 in the Flump project on 22 December 2026, from a page that set each one out in plain words with this draft's recommendation, and H5 on 24 December 2026. An AI model recorded the answers here.

| #   | Question                                                                                                                                 | This draft's recommendation                                                                                                            | Owner's answer                                                                                                                                                                                              |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| H1  | When one member deletes a joint item, does the other keep a copy?                                                                        | Yes (risk H11). The plan is silent                                                                                                     | **Yes**, once two people can edit the same item. Nothing built today needs it                                                                                                                               |
| H2  | Retention in section 5.6: delete membership and household rows on leaving, keeping no "former member" record                             | Yes                                                                                                                                    | **Yes**                                                                                                                                                                                                     |
| H3  | Does a joint item the other member entered reach my AI connection without their opt-in?                                                  | No (section 7). This changes one line of the plan's page table                                                                         | **No**                                                                                                                                                                                                      |
| H4  | Turn the switch on before the solicitor has answered, once the charity review, the signed DPIA and the approved help line wording exist? | The owner's call; CD9 says C3 onward comes after launch and the solicitor's view. The page the owner answered from recommended waiting | **"Open without waiting"**                                                                                                                                                                                  |
| H5  | Accept the residual risks in section 9, in particular H10, H14 and H17, which no control removes                                         | The owner's call. It no longer waits for a charity's view                                                                              | **"Accept as it stands"** (24 December 2026), after accepting four changes that reduce them ([decision](../audit/plans/decisions/2026-12-23-household-sharing-safeguards.md)). That covers H10, H14 and H17 |
| H6  | Are household actions written to the audit trail (section 2.3)?                                                                          | Joining and leaving on the actor's own trail, naming nobody else; sharing switches not at all                                          | **As recommended**                                                                                                                                                                                          |
| H7  | Does an item marked "joint" before or outside the household become visible on joining?                                                   | No. Joining shares nothing; each item is chosen on its own                                                                             | **No**                                                                                                                                                                                                      |

## 12. Residual risk and sign-off

**Residual risk (AI drafter's view):** medium overall, and high for a person who is being coerced (H17), whose device is in someone else's hands (H14), or who needs a route to help (H10). Four changes on 23 December 2026 (an always locked phone app, a recent sign-in before sharing starts, past balances private at first, and stopping from the phone) lower H14, H17 and H22, and do not remove H14 or H17. The controls make the feature much safer than full mutual visibility, and they make refusing, undoing and leaving quiet. They do not make it safe for everyone. No specialist has reviewed this design (section 10). If the owner judges that the risk stays high, asking the ICO before going ahead must be considered with the solicitor.

### Sign-off

| Role                                   | Name | Decision | Date       | Notes                       |
| -------------------------------------- | ---- | -------- | ---------- | --------------------------- |
| Owner, for Flump Tech Ltd (controller) | Marc | Accept   | 2026-12-24 | Sections 0 to 11. See below |
| Solicitor                              |      |          |            |                             |

The owner answered "approved" in the Flump project on 24 December 2026, naming this document by its title, and accepted what no control removes (H5) the same day. The version on the main branch that day did not yet describe the four changes the owner had accepted on 23 December 2026. This version does, and nothing else in sections 0 to 11 changed after the approval except the record of it. An AI model recorded it here.

### Addenda

Each addendum is approved on its own. The approval of sections 0 to 11 does not cover them, and all of them were approved by 24 December 2026.

| Addendum                                                  | Role                                   | Name | Decision            | Date       | What was approved                               |
| --------------------------------------------------------- | -------------------------------------- | ---- | ------------------- | ---------- | ----------------------------------------------- |
| 12A, retirement estimate sharing and the household target | Owner, for Flump Tech Ltd (controller) | Marc | Accept with changes | 2026-12-22 | The addendum with corrections A1 to A4          |
| 12B, income comparison for the Child Benefit charge       | Owner, for Flump Tech Ltd (controller) | Marc | Accept with changes | 2026-12-22 | The addendum with corrections B1 to B6          |
| 12C, shared budget and shared breathing room              | Owner, for Flump Tech Ltd (controller) | Marc | Accept              | 2026-12-24 | The addendum as it stands                       |
| 12D, shared check-in                                      | Owner, for Flump Tech Ltd (controller) | Marc | Accept              | 2026-12-24 | The addendum as it stands                       |
| 12E, two currencies in one household                      | Owner, for Flump Tech Ltd (controller) | Marc | Accept              | 2026-12-24 | The addendum as it stands                       |
| 12F, the years between two retirements                    | Owner, for Flump Tech Ltd (controller) | Marc | Accept with changes | 2026-12-24 | The addendum with a 30-day limit on the figures |

The owner approved 12A and 12B in the Flump project on 22 December 2026, from a page that set out both addenda and their corrections in plain words and in full. The owner approved 12C, 12D and 12E there on 24 December 2026 ("Approve all three"), from a card with a file that set out all three in full. The owner approved 12F the same day, from a card that put the question and three choices, and chose "Approve, with a 30-day limit". An AI model recorded them here.

### AI review record

| Reviewer                                                                        | Date       | Verdict                                                               |
| ------------------------------------------------------------------------------- | ---------- | --------------------------------------------------------------------- |
| Claude Fable (an AI model), a separate decider that wrote none of this document | 2026-11-25 | Sound as a draft once the listed changes are made. See the note below |

The reviewer required four changes, all made in this version: an existing "joint" marker must not be shared by joining (sections 2.3 and 5.1, risk H18, decision H7); a statement on the audit trail (section 2.3, risk H21, decision H6); a necessity and proportionality section (2.6); and the charity pack made to stand alone. Its advisory points were also applied (5.2 as working positions, who a person is joining, CD9 in section 10, a privacy notice for a partner who never joins). On a second look the same day the reviewer found all four closed and nothing new blocking, and gave the verdict "Sound as a draft for the owner to sign"; the first verdict is kept in the table because it is the one given on the text as first written. On that second look it did not re-read sections 5.2 and 5.6. The reviewer did not verify the legislation text, the ICO page or the charity websites; it relied on the drafter's quotations.

An AI review is not a legal opinion and does not stand in for any row of the sign-off table.

## 12A. Addendum: C6 retirement estimate sharing and the household target (approved by the owner)

> **AI draft, 20 December 2026, written by Claude (an AI model) from the C6 backend code behind the off switch. Approved by the owner on 22 December 2026 with corrections A1 to A4 below (section 12, "Addenda").** Not reviewed by a solicitor or any specialist charity. The approval covers this addendum only, not the rest of this document.

**What is newly stored.** `household_members.shares_retirement_estimate` (off by default) records whether a person shares their own retirement estimate with their household. `households.retirement_target_yearly_gbp` holds one yearly retirement income target for the household, which either member can set or clear. Who set it is not stored (G4). Both go when the household closes, on leaving or erasure, so a later household starts with nothing shared.

**What the other member sees.** Only for a member who shares, and only figures worked out from that member's own saved rows. Exactly these leave for each sharing member:

- their retirement age, only while it is still in the future; once it has come, only a flag that says they have retired, with no age;
- their yearly income after their own income tax in the lower, middle and higher cases, as it stands once both members have retired, or, when there is none, whether that is because their income tax could not be worked out or their plan has ended by then;
- their own State Pension a year, before tax, or that it is left out;
- a flag that says whether that yearly income includes their State Pension.

The combined block carries the two incomes added together per case and a flag that says the members retire in different years. It carries no age, date or count of years. No current age, birth year, inputs, accounts, budget lines or salary leave.

**Age can be worked out.** A sharing member's retirement age is shared, and the other person may be able to work out roughly how old they are from it. A member can change their own retirement age and watch whether the combined figure starts at a later retirement; with the other member's retirement age, that gives roughly how old the other member is. This is not hidden. The switch says so before a person shares. Tax and State Pension stay per person. A member who does not share is left out with no placeholder, and a member who shares but has no estimate reads the same, so nothing says whether the other person has a plan (G3). The combined figure adds the after-tax incomes and starts at the later of the two retirements. It is an illustration, not advice.

**Note, 24 December 2026, not part of this approval.** Section 12F, approved by the owner on that day, covers one more block, what the estimates count, and a point about how closely age can be worked out. It also changes three things said here. Each sharing member's estimate is now stored, which "What is newly stored" does not list. The figures are worked out at most once every 30 days, so the first sentence of A1 no longer holds. And a member can change their own retirement age to work out the other's age only once every 30 days.

**Rights.** Each person's export notes their own sharing choice and the household target. The target is a figure both members can change, so it is treated like a joint item (section 5.1): it is in both exports, and leaving removes it for both. AI connections read none of it (G9).

**Risks for the owner to weigh.** The target could be used to pressure a partner about money in later life (risk H17 applies). An estimate shared under coercion shows the other person a figure built from income and pension details (H14, H17). Stopping sharing and leaving are at once and silent (G5). No new risk ID is added; the solicitor question, if any, is whether a target either member can edit needs any wording in the privacy notice.

### Corrections to 12A (22 December 2026, approved with it)

- **A1.** The figures are worked out afresh from the member's saved rows each time the view is read. A change to one member's pay, savings, pension or plan can move the figures the other member sees. Nothing says what changed, when, or that the other member changed it (G4).
- **A2.** A member who lives outside the UK is left out with no placeholder, as one who does not share is. A household in two currencies is shown no figures.
- **A3.** The phone app has the same view, target and switch. They work online only, and the household's answers are never written to the phone's offline copy.
- **A4.** The help line (G10) was removed from the household screens on 22 December 2026 (owner), so it is not a safeguard for this addendum. The owner has not yet said what replaces it. (Answered on 23 December 2026: nothing does. See section 10.)

**Clarification, 22 December 2026, added after the approval and not part of it.** The two countries Flump knows, the UK and Ireland, use different currencies. So a household with one member in each is a two-currency household, and gets the currency message, not a silent gap (A2). The silent gap appears only when a member outside the UK shares with someone in the same currency.

## 12B. Addendum: C6 income comparison for the Child Benefit charge (approved by the owner)

> **AI draft, 21 December 2026, written by Claude (an AI model) from the C6 backend code behind the off switch. Approved by the owner on 22 December 2026 with corrections B1 to B6 below (section 12, "Addenda").** Not reviewed by a solicitor or any specialist charity. The approval covers this addendum only, not the rest of this document.

**What is newly stored.** `household_members.shares_income_comparison` (off by default) records whether a person lets their household compare their income for the High Income Child Benefit Charge. It goes with the member row when the household closes, on leaving or erasure, so a later household starts with it off. The household row keeps the last answer, so it is worked out at most once every 30 days (owner, 21 December 2026): `households.income_comparison_higher_slot` (which of the two members' places, 1 or 2, had the higher income, empty for equal; never a user id or an amount) and `households.income_comparison_worked_out_at` (when). It goes with the household on leaving or erasure; switching the comparison off and on again keeps it. Nothing else is stored: not an income, the children or who claims Child Benefit. The claimant stays in the person's own browser session (DECISIONS E25 D4). Since 22 December 2026 a person may save the number of children they get Child Benefit for on their own profile (DECISIONS, "Child Benefit on Income"); it is never read for the household or shown to the other member.

**What the other member learns.** Only when both members have switched the comparison on, and only one of three answers from their own side: their income is higher ("you"), the other member's is ("other"), or the two are equal ("equal"). Each income is that member's adjusted net income worked out from their own saved profile (salary, pension and region), never from Budget. No amount, percentage, salary or income leaves. When either switch is off, or either member has no usable saved salary, the answer is empty, and the empty answer is the same whichever of those it is.

**The other member can narrow an income down.** This is not hidden. One answer says whether the other member's income is above or below your own. A member could change their own saved salary again and again and watch the answer flip, and so narrow the other member's income down to a small range, a search by halves. To slow this, the owner decided on 21 December 2026 that the answer is worked out at most once every 30 days. Within 30 days of an answer, Flump gives that answer again without reading either salary, so a changed salary changes nothing until the 30 days are up. Switching the comparison off and on again does not start a new answer; only the household's end clears it. Both members leaving and forming a new household does start afresh, but that needs the other member to act too. An answer that cannot be worked out (a missing salary) is not stored. The residual risk: the search by halves still works, at roughly one step a month, so narrowing an income to within a few thousand pounds takes about three to five months rather than minutes (B1). The cost the owner accepted: after a real pay change the answer can be up to 30 days old. The switch says the answer is checked at most once every 30 days, and that the other member could still narrow the income down over many months.

**The answer can change without notice (G4).** When the other member edits their own saved salary, the answer can flip once the 30 days since the last answer are up. Flump tells neither member that the other changed anything, and nothing records who changed what.

**Rights.** Each person's export notes their own comparison choice and the household's last answer, from their own side and with no date. The stored time is kept only to run the 30 days: it is often the day the other member opened the pay rise page, or the Child Benefit section of their Income page, so showing it would reveal their activity (G4). The stored tax year shows the same thing only around 6 April, and is not exported either. AI connections read none of it (G9): the route is not in the AI tools, and nothing about the comparison is in the context pack.

**Risks for the owner to weigh.** Under coercion, a partner could pressure the other to switch the comparison on and then use the search by halves above to learn their income (H14, H17). Stopping and leaving are at once and silent (G5). No new risk ID is added. Item 14 of [legal-pages-review.md](legal-pages-review.md) (whether one neutral line on the Child Benefit charge for two incomes is within the advice boundary) is still open.

### Corrections to 12B (22 December 2026, approved with it)

- **B1.** Narrowing an income to within a few thousand pounds takes about three to five months, not most of a year as first drafted (corrected above). For example, from a starting guess of £40,000 to £100,000, four answers over 90 days narrow it to about £4,000 and five over 120 days to about £2,000.
- **B2.** Within 30 days of an answer neither salary is read, so an answer that turns empty in that time tells the other member that this member has switched the comparison off or now lives outside the UK. Stopping is unannounced, but it can be noticed.
- **B3.** The last answer stays stored, and stays in both members' exports, after either member switches the comparison off. Only the household's end clears it.
- **B4.** Each income is worked out from the member's saved employment type, salary, pension and region. Student loan plans are read with them and do not change it. Other income, such as rent or savings interest, is not counted, so the answer can be wrong for a member who has it. A member who is not saved as employed gives an empty answer.
- **B5.** The answer is also empty when either member lives outside the UK. A household in two currencies gets no comparison.
- **B6.** The switch and the answer are also on the phone app, online only, and never written to its offline copy. The help line (G10) was removed on 22 December 2026 (owner), so it is not a safeguard for this addendum.

**Clarifications, 22 December 2026, added after the approval and not part of it.**

- A member can move to a country with the other currency without leaving the household (12E). So an answer that turns empty within 30 days means that this member switched the comparison off or moved, and the household pages show a move, so the other member can tell which (B2).
- A missing salary empties the answer only when it is next worked out, not within the 30 days.
- "At once and silent" above means unannounced. Stopping can still be noticed (B2).

## 12C. Addendum: C5 shared budget and shared breathing room (approved by the owner)

> **AI draft, 22 December 2026, written by Claude (an AI model) from the C5 design, [`E34-C5-plan.md`](../audit/plans/E34-C5-plan.md).** Approved by the owner on 24 December 2026 (section 12, "Addenda"). Not reviewed by a solicitor or any specialist charity.

**What is newly stored.** `household_shared_budget_entries` lists which of a person's own budget lines they share with their household. `household_members.shares_housing_line` (off by default) does the same for the line that reads a saved rent or mortgage, whether Budget added it or the person linked it. Both go when the household closes, on leaving or erasure, so a later household starts with nothing shared. A line that becomes income loses its share at once. Clearing financial data (a reset) keeps the household but stops every one of these shares.

**What each member sees.**

| The other member sees, for a line its owner shares                           | The other member never sees                                                                         |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Its name and category                                                        | Any income line, or that one exists. Income lines cannot be shared                                  |
| Its monthly amount as it counts in the owner's own budget, this month        | The whole amount of a joint line, or the percentage. For a joint line at 50% they can work both out |
| Whether it is joint                                                          | Its notes, dates, frequency, planned changes or essential mark                                      |
| That it belongs to the other person ("added by")                             | A line that is not shared, a count of such lines, or a total that includes one (G3)                 |
| The household total, a subtotal for each category, and shared breathing room | A subtotal for each person, or either person's own total, left over or breathing room               |

**A change shows without notice (G4).** A shared line follows its owner's budget: a new name, category or amount shows the next time the other member looks, with no word of when. A line linked to a savings account or a debt shows that account's monthly amount, even when the account itself is not shared. The switch says so.

**Each person's shared costs can be added up.** No screen gives a subtotal for a person, but every line says who added it, so either member can add up the other's shared lines. That is not hidden and is not a safeguard.

**What breathing room can reveal.** It is worked out only from shared lines and shared accounts. A shared debt account counts through its minimum payment, saved or estimated, which the household view of accounts does not list. The note beside the switches says both. The essential mark is not shown, but because the essential total is, the other member can often work out which lines carry it.

**What the rent or mortgage line can hint at.** Budget adds that line only while the person has no housing line of their own running. If they share it and later add their own, it leaves the household budget, because the new line is not shared. The other member sees only that it has gone, as they would if the saved rent had been cleared, or sharing had stopped.

**Rights.** Each person's export notes the ids of the lines they share and their housing line choice, never the other member's. AI connections read none of it (G9).

**Risks for the owner to weigh.** The help line (G10) was taken off the household screens on 22 December 2026 (DECISIONS), and on 23 December 2026 the owner decided that households open without one ([decision](../audit/plans/decisions/2026-12-23-household-launch-conditions.md)). So the control for H10 is missing, and this addendum widens what can be shared under pressure. A budget line's name can say more than an account's ("Solicitor", "Counselling"), so sharing under pressure (H17) could reveal more here than in accounts. Nothing can tell a willing share from a demanded one. Leaving income out limits what can be demanded through this screen. A line's name is free text the other member sees (H19). Stopping and leaving are at once and silent (G5). No new risk ID is added.

## 12D. Addendum: C5 shared check-in (approved by the owner)

> **AI draft, 22 December 2026, written by Claude (an AI model) from the C5 design, [`E34-C5-plan.md`](../audit/plans/E34-C5-plan.md).** Approved by the owner on 24 December 2026 (section 12, "Addenda"). Not reviewed by a solicitor or any specialist charity.

**What is newly stored.** `household_shared_accounts.share_ref` is a random reference for each shared account, made when it is shared and gone when sharing stops. `household_account_matches` records that a person says one of their own joint accounts is the same as one the other member shares. The match belongs to the person who made it. Only two accounts of the same kind (both money held, or both money owed) and currency can be matched, and both must be marked joint. It ends when the other member stops sharing, when either leaves or is erased, when either account is deleted (a reset of financial data deletes them), when the other member closes theirs, or when the person removes it. If the person closes their own, or either account stops being joint, or its currency changes, the match is kept but not used or shown, and works again if that is put back or the account is opened again.

**What each member sees.** A person sees the other member's shared joint accounts in a list to match from, by name and type: nothing that the household view does not already show. In their own check-in they are offered the matched account's balance for that month, if the other member recorded one. An estimate Flump worked out, or the balance the account was added with, is not offered. They choose whether to use it. Nobody's record is changed by the other person (G6). A match the server refuses gets the same answer whatever the reason, so it never tells anyone that an account exists (G3).

**An offer says that a balance exists.** When an offer shows, the other member's shared record has a balance for that month. The household view already shows this through the account's monthly history, but an offer makes it easier to notice. No screen says who has or has not checked in, and no date, time or source of the balance is shown (G4). The other member is never told that a match was made or used.

**Rights.** Each person's export notes their own matches, by their own account id only. AI connections read none of it (G9).

**Risks for the owner to weigh.** A person could watch for offers to learn when the other member keeps their records up to date (H4). If sharing stops and starts again, their match is gone, so they could tell that it had stopped. Matching adds no figure they could not already see. No new risk ID is added.

## 12E. Addendum: two currencies in one household (approved by the owner)

> **AI draft, 22 December 2026, written by Claude (an AI model) from the code behind the off switch.** Approved by the owner on 24 December 2026 (section 12, "Addenda"). Not reviewed by a solicitor or any specialist charity.

**What changes.** Two people who use different currencies can share a household. Each sees the accounts and costs shared in it, household net worth and shared breathing room in their own currency. Flump converts them at the day's public exchange rate and shows the original amount, the rate and its date.

**What is newly stored.** Nothing about a person. No converted amount is kept: each is worked out when the page is opened. The exchange rates are the ones Group expenses already keeps (`exchange_rate_days`): a day and the rates, the same for everyone.

**What leaves Flump.** Flump's server asks Frankfurter (`api.frankfurter.dev`) for a date and a fixed list of every currency Flump knows. It sends the same request whoever is asking, so it shows nothing about a person, a household or which currencies are in use. A person's browser or phone never contacts Frankfurter.

**What the other member learns.** That the two currencies differ, on joining, even if neither person shares anything. While Flump has only pounds and euros, that tells them which currency the other uses, and so probably which country they live in. A shared account or cost also shows the currency it is kept in. A cost linked to an account that is not shared shows that account's currency when it differs from the viewer's own, as it already shows the account's monthly amount. Housing that adds mortgages in two currencies shows no original amount, but the other currency is named in the list of rates used. The note beside the switches says that an original amount can show. No currency is named for anything that is not shared. Before this change, someone holding an invitation link was told that the currencies differed before joining. Now that shows only to a member.

**A move can show (G4).** A person who changes country changes currency, and the household pages then change for the other member too. Accounts the person typed in change currency with them. Flump sends no message and records nothing about it, but the other member can see that the two currencies now differ, even if nothing is shared, and the new currency on any account that is. While Flump has only pounds and euros, that probably tells them the new country. This matters most for a person who has moved away from the other without telling them. Leaving the household first avoids it. No country can be changed in either app yet, so a warning beside that choice is for whoever builds it.

**Accuracy.** Converted amounts are marked approximate, with the rate's date. Past months use the same rate as today. With no recent rate no figure is shown, rather than a total that leaves an account or cost out.

**Rights and control.** Each person can stop sharing an account or cost, or leave, whether or not there is a rate. The lists of a person's own shared accounts and costs go only to that person. A person's export is unchanged, and holds no converted amount. AI connections read none of it (G9).

**Risks for the owner to weigh.** Currency as a sign of where someone lives, and a move showing without a message (H14, H17). Refusing mixed households, as before, avoided the second but told anyone holding a link about the first. No new risk ID is added.

## 12F. Addendum to 12A: the years between two retirements, and what the estimate counts (approved by the owner)

> **AI draft, 23 December 2026, written by Claude (an AI model) from the design and the C6 code behind the off switch. Approved by the owner on 24 December 2026 with a limit: the shared figures are worked out at most once every 30 days (section 12, "Addenda").** The parts about the limit were written that day, after the approval, to record what was built for it. Not reviewed by a solicitor or any specialist charity. The approval covers this addendum only, not the rest of this document.

**What newly leaves.** When both members share and retire in different years, one more block is sent: which member retires first ("you" or "other"), that member's yearly income after their own income tax in the lower, middle and higher cases in their first retired year (this year, when they have already retired), and a flag that says whether that income includes their State Pension. It carries no age, date or count of years. It is not sent when that member's income tax could not be worked out or their plan ends before the other member retires.

**What is newly stored.** Each sharing member's estimate (`household_members.retirement_estimate`: their age, retirement age, yearly income after tax for each year of the plan, and State Pension age and amount) and when it was worked out (`household_members.retirement_estimate_at`), on their own member row. It is worked out at most once every 30 days (owner, 24 December 2026). The other member is still sent only the figures listed here and in 12A. Both go with the household, on leaving or erasure. Stopping sharing hides the estimate at once and keeps it unread, so switching off and on does not start a new one. A financial data reset clears the estimate but not the time, so that member is left out of the view until the 30 days end.

**What is not sent.** Neither member's pay. The block is one person's income and the screen says so. It is not compared with the household target.

**What the estimate counts.** Each member's figures are now the same as on their own Retirement page: spending changes, the Lifetime ISA bonus and final salary or career average pensions are counted where the own page counts them. No amount is sent for any of these on its own.

**What the other member can work out.**

- With two figures for the member who retires first, the other member can subtract one from the other and, using the State Pension amount already shared, work out roughly what other income starts between the two retirements, such as a pension or a Lifetime ISA.
- For a member who has already retired, the figure is for this year, so it moves each year without the other member doing anything. A jump, or the State Pension flag turning on, can show the year they reach 55 or 57, 60, or State Pension age, and so their age.
- For a member who has not retired yet, the flag sits beside their retirement age. "Retires at 67, State Pension not included" suggests a State Pension age of 68, which narrows down their year of birth.
- Money is taken from pots in line with planned spending, so a planned change in spending moves the figures. The other member can see that income rises or falls between two years, and roughly by how much.
- A final salary pension is the same in all three cases, so three figures that are close together suggest a fixed income, such as one of these or cash savings, and roughly its size after tax.
- The block says which member retires sooner.
- A figure of £0 shows that nothing counted has started for that member in that year.

The sharing switch now says that the income can be shown for two different years (this year, for someone already retired). It says the other person may be able to work out how old the sharer is, and that the second year can move with the other member's retirement age, at most once every 30 days. It says the figures can be up to 30 days behind the sharer's own page, and so does the household view. It also says they may work out roughly what income starts and how planned spending changes.

**A point about 12A as approved.** The year the shared figures are shown for is the later of the two retirements, and each member chooses their own retirement age. A member who saves different retirement ages for themselves can read the other member's income year by year, from that member's retirement and in most cases to the end of their plan, and can find that member's age to the year. 12A says only that age can be worked out roughly. This block makes the first of those years visible without any such change. Since 24 December 2026 a member can move the year at most once every 30 days. The search still works, slowly: about twelve years of income in a year, and the other member's age to the year in about six months. A new household starts afresh, but that needs the other member to act too.

**Rights.** Each person's export notes their own kept figures, never the other member's and with no date. The time is often when the other member opened the view, so showing it would reveal their activity (G4). It is never sent to either member. AI connections read none of it (G9).

**Risks for the owner to weigh.** The figure for the years when one person has stopped work could be used to pressure a partner about when they retire or what they bring in (H17). An estimate shared under coercion now shows more (H14, H17). Stopping sharing and leaving remain at once and silent (G5). No new risk ID is added.

## 13. Sources read on 25 November 2026

- legislation.gov.uk, latest revised text of the laws marked as read in [`solicitor-questions.md`](./solicitor-questions.md), "The law behind the privacy assessments".
- ico.org.uk, "When do we need to do a DPIA?" (marked by the ICO as under review).
- Not re-read today, cited from the plan: the definition of economic abuse in that list; FCA FG21/1; the UK Finance Financial Abuse Code; Surviving Economic Abuse's good practice guide. The other data protection laws in that list that this document uses were applied from the drafter's knowledge and not re-read.
