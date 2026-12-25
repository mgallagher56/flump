# DPIA: View-only access

> **v0.1, 25 December 2026. Agent-drafted, approved by the owner on 25 December 2026 with items 2 to 6 of section 5 open. A separate AI reviewer read it on 25 December 2026 and signed it with changes, which are made here. Not legal advice.** Written from the plan, before any code. The feature must not reach anyone, testers included, until the items marked "before testers" in section 5 are closed.

This assessment follows the ICO's DPIA guidance. The laws behind it are listed in [`solicitor-questions.md`](./solicitor-questions.md), "The law behind the privacy assessments".

## 1. Screening

A person can let one named person, such as their accountant or financial adviser, look at chosen parts of their finances for a set time. A DPIA is done because this shows financial data to someone else, because a person can be pushed or tricked into it, and because it holds the email address of someone who may not use Flump.

## 2. The processing

| Item                        | Entry                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Purpose                     | Let a person show their figures to someone who helps them, without sharing a sign-in or sending files                                                                                                                                                                                                                                                                                                                                                                         |
| Necessary and proportionate | The person ticks each part, sees a preview of what the viewer will see, and picks an end date of 1, 3 or 12 months. Alternatives: a shared sign-in gives everything and the power to change it; a downloaded file can never be stopped. Printing Clear view stays possible for people who want no link at all                                                                                                                                                                 |
| Data subjects               | The person giving access; the viewer; people whose names or details are in the parts shown, such as a client named on a tax record or the other holder of a joint account                                                                                                                                                                                                                                                                                                     |
| Data newly held             | The viewer's email address, typed by the person; whether they are an accountant, an adviser or someone else; the parts and tax years ticked; when access was given, first used, last used and ended; a one-way code of the link                                                                                                                                                                                                                                               |
| What can be shown           | Self Assessment records for the tax years ticked; pay and pension payments; what the person owns and owes; the budget. Receipts are not part of the first version and need this assessment updated first                                                                                                                                                                                                                                                                      |
| Never shown                 | Notes written in Flump; past pay, meaning the amounts kept from before a change; anything the other person in a household shares; group expenses; Business records; AI connections; saved plans; sign-in and payment details. The viewer is not told which parts were left out                                                                                                                                                                                                |
| Who sees it                 | The viewer, signed in to their own Flump account with the email address the person typed. They can look and nothing else. An AI connection of theirs never reads it                                                                                                                                                                                                                                                                                                           |
| Recipients                  | No new processor. Flump does not send the link and does not email the viewer                                                                                                                                                                                                                                                                                                                                                                                                  |
| Kept                        | A link that is not used stops working after 7 days, and the daily clean-up deletes it with the email address. When access ends, the viewer sees nothing more, and the record of it (who, what and when) is kept for 13 months so that the person can check who could see their figures. It goes sooner if the person deletes their account. If the viewer deletes theirs, or asks for their email address to be removed, access ends and the record stays without the address |
| Lawful basis (proposed)     | Contract with the person giving access, who asks Flump to show it. Contract with the viewer once they have an account. Legitimate interests for the viewer's email address before then: it is used only to check that the right person opens the link. Legitimate interests for keeping the record after access ends. **For the solicitor**                                                                                                                                   |
| Roles                       | Flump is the controller for showing the figures and for the record of access. A professional viewer is responsible in their own right for what they write down, copy or use in their work. For client details on tax records, where the person is the controller and Flump their processor, the person's choice to give access is the instruction. **For the solicitor**                                                                                                      |

## 3. Risks and mitigations

None of these is built yet. Each one is a condition of the build.

| #   | Risk                                                                                                                         | Mitigation                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Residual     |
| --- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| R1  | Someone is pushed or tricked into giving access, for example by a scam, or by a partner or relative who controls their money | Nothing is ticked without being shown; the screen says that Flump does not check who the viewer is, and that no one from Flump will ever ask for access; the viewer can never move money or change anything, because Flump cannot; access is short by default and Settings always shows it; stopping takes one press and never asks the person to sign in again; the viewer is not told when access is stopped, and sees the same words as when it runs out | Medium       |
| R2  | The wrong person opens the link                                                                                              | The signed-in, confirmed email address must match the one typed. A link sent on is no use to anyone else. If the sign-in service gives no confirmed address, access is refused                                                                                                                                                                                                                                                                              | Low          |
| R3  | The email address is typed wrongly, or an office shares one address                                                          | The address is shown again before access is given. The screen asks for the person's own work address, not a shared one                                                                                                                                                                                                                                                                                                                                      | Medium       |
| R4  | The viewer sees more than was ticked, or changes something                                                                   | The viewer has one separate, look-only address on the server. They never act as the person. The server sends only the ticked parts, checks the access on every request, and has tests for each part left out                                                                                                                                                                                                                                                | Low          |
| R5  | Access is forgotten and goes on                                                                                              | It always has an end date, 12 months at most. Settings shows who has access, until when, and the last day they looked                                                                                                                                                                                                                                                                                                                                       | Low          |
| R6  | The viewer keeps a copy                                                                                                      | It cannot be prevented. The screen says so before access is given, and so do the terms and the notice                                                                                                                                                                                                                                                                                                                                                       | Medium       |
| R7  | Someone who gets into an open Flump account gives themselves access                                                          | Giving access, adding a part or renewing needs a sign-in from the last 15 minutes. It is written to the person's record of sensitive actions                                                                                                                                                                                                                                                                                                                | Low          |
| R8  | Other people's details are shown: clients, a joint holder, a child                                                           | The preview shows the names as the viewer will see them. The other household member's figures are never included. The notice tells clients that a tax record can carry their name                                                                                                                                                                                                                                                                           | Low          |
| R9  | The viewer does not expect their use to be recorded                                                                          | Their first page says that the person can see the last day they looked. Only the day is held, not the time or the pages                                                                                                                                                                                                                                                                                                                                     | Low          |
| R10 | A copy of the database shows who someone's adviser is                                                                        | The email address is encrypted once `NAME_ENCRYPTION_MODE` is set                                                                                                                                                                                                                                                                                                                                                                                           | Low once set |

## 4. Rights

- **A copy of your data.** The person's download has each access they gave: the email address, the parts and the dates. The viewer's download has the fact and dates of each access they were given, and never the other person's figures.
- **Deleting.** Deleting an account ends every access it gave or received, at once. Deleting financial data ends every access the person gave.
- **Ending it from the other side.** The viewer can end an access they were given, in Flump.
- **Someone whose email address was typed and who has no account** is told what Flump holds on the page that the link opens, and can email to have it removed.

## 5. Owner decisions

1. Done: the owner approved this assessment and the words in section 6 on 25 December 2026.
2. **Before testers:** `NAME_ENCRYPTION_MODE` is set on the backend, and it is confirmed that the sign-in service always passes on a confirmed email address.
3. **Before testers:** the notice is published and the terms are in force, at least 14 days after they are published. Every mitigation in section 3 is built and tested, and a security review has passed.
4. **Before testers:** this feature has its entries in [`ropa.md`](./ropa.md) and [`data-map.md`](./data-map.md).
5. **Before everyone:** ask the solicitor to confirm the lawful bases and roles in section 2, whether a professional who relies on Flump's figures makes Flump responsible for more, and whether showing a person's figures to their adviser touches a regulated activity.
6. **Before everyone:** decide the price. If access becomes part of Flump Plus, the terms need a further version.

Residual risk: medium (R1, R3, R6). No prior consultation with the ICO is proposed. No views were sought, because nobody uses the feature yet.

## 6. Words for approval

### Privacy notice

**What we hold and why: new part, "View-only access", after "Sharing a household".**

You can let someone, such as your accountant or financial adviser, look at parts of your finances. Each access is for one named person. You type their email address, choose what they can see and choose when it ends: after 1, 3 or 12 months. You give them the link yourself. We do not send it. For each access we hold:

- the email address you typed, and whether they are an accountant, an adviser or someone else
- the parts and tax years you chose
- when you gave access, the day they first looked and the day they last looked, and when it ended
- a one-way code of the link

They sign in to their own Flump account with that email address. They can look at what you chose, as it stands on the day they look. You can choose from your tax records for the tax years you tick, your pay and pension payments, what you own and owe, and your budget. They cannot change anything, and an AI connection of theirs never reads it. They never see notes you write in Flump, your receipt files, your past pay, your household, your group expenses, your Business records, your AI connections, your saved plans, or your sign-in and payment details. What you choose can include other people's names, such as a client's name on a tax record.

You can stop it at any time in Settings. Lawful basis: our contract with you, and with the other person once they have an account. For their email address before then, and for the record we keep after access ends, our legitimate interest in checking that the right person opens the link and in letting you see who could look at your figures.

**New section, "If someone gave you view-only access", after "If someone added you to an expense group".**

Someone who uses Flump can let you look at parts of their finances. This section is for you.

- **What we hold:** the email address they typed for you, whether they said you are an accountant, an adviser or someone else, what they let you see, and the first and last day you looked. If you open a Flump account, the rest of this notice covers that too.
- **Why:** to check that the right person opens the link, and so that they can see who can look at their figures. We use it for nothing else, and we do not email you about it. It came from the person who gave you access. Lawful basis: our legitimate interest, and theirs, in checking who opens the link and keeping a record of who could look. Once you have an account, our contract with you as well.
- **Who can see it:** the person who gave you access. They can see the first and last day you looked, but not the time or which pages.
- **How long we keep it:** 13 months after the access ends. If the link was never used, we delete your email address in our daily clean-up once the link stops working, 7 days after it was made. If you delete your Flump account, we remove your email address from the record then.
- **What you do with their figures:** if you copy or use them for your work, you are responsible for that under data protection law.
- **Your rights:** you have the rights listed under "Your rights", including the right to object. If you do not want us to hold your email address, email us and we will remove it, which also ends the access. If you have opened the link, you can end the access yourself in Flump. You can also [complain](/privacy#complaints).

**Details about your clients: one more line.**

- If you give someone view-only access to your tax records, they can see a client's name where a record has one. They never see your clients' email or postal addresses.

**Who we share data with: one more paragraph.**

**People you give view-only access.** They see the parts you chose, until the end date or until you stop it. We cannot take back what they have already seen or copied. We do not check who they are or whether they are qualified.

**How long we keep it: one more line.**

- **View-only access:** a link that is not used stops working after 7 days. Our daily clean-up then deletes it, with the email address you typed. When access ends, we keep the record of who could see what, and when, for 13 months, or until you delete your account if that is sooner. If the other person deletes their account or asks us to remove their email address, the record stays without it. Deleting your financial data ends any access you have given.

**Your rights: two changes.**

- "Get a copy" adds: If you have given view-only access, both have the email address, what you chose and the dates. If someone gave you access, both have the dates, and none of that person's figures.
- The list of uses you can object to adds: "the email address of someone given view-only access, and the record of access that has ended".

**Changes to this notice: the line for the new version.**

Adds view-only access: what we hold when you let someone look at your figures, what they can see, how to stop it, how long we keep it, and a section for the person given access.

### Terms of use

**New section, "View-only access", after "Sharing a household".**

- You can let someone look at parts of your finances in Flump, such as your accountant or financial adviser. Each access is for one named person. You choose what they can see and when it ends. The privacy notice says what we hold.
- You choose who to give it to. We do not check who they are or whether they are qualified, and we do not recommend anyone. No one pays us to be recommended or chosen.
- Give it only to someone you know and trust. No one from Flump will ever ask you for access.
- They need their own Flump account, with the email address you typed. They can look and cannot change anything.
- You can stop it at any time in Settings. They then see nothing more in Flump, but we cannot take back what they have already seen or copied.
- Giving someone access does not make them your agent with HMRC or let them act for you. That is a separate step, outside Flump.
- What they tell you is their own advice, under your agreement with them. We are not part of it.
- If someone gives you access, use what you see only to help that person, and keep it private, unless the law requires otherwise. The figures are what they entered and Flump's estimates, so check any figure you rely on.
- You must not let anyone else use your account to look at another person's figures. If you both agree that a colleague needs to look, that person can give your colleague access of their own.

**Changes to these terms: the line for the new version.**

Adds view-only access, where you can let someone such as your accountant look at parts of your finances for a set time, and stop it whenever you like.

## Sign-off

| Role  | Name    | Date             | Decision                                                                                                   |
| ----- | ------- | ---------------- | ---------------------------------------------------------------------------------------------------------- |
| Owner | (owner) | 25 December 2026 | Approved, for accountants, advisers and someone else (card, 10:37 AM). Items 2 to 6 of section 5 stay open |
