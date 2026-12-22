# DPIA addendum: receipt reading (draft)

> **Draft v0.1, 22 December 2026. Agent-drafted, unreviewed and unsigned. Not legal advice.** An addendum to the E19 B2 DPIA, beside [`dpia-ask.md`](./dpia-ask.md). The feature is built and switched off. It must not reach anyone, testers included, until the owner signs this.

Law: UK GDPR Article 35 and the Data Protection Act 2018, following the ICO's DPIA guidance.

## 1. Screening

A DPIA is needed: a large language model reads a document that can hold details of the person and of others, and the document leaves the UK and the EU. The rollout key `receiptReading` is `off` by default, and the server also needs `RECEIPT_READING_ENABLED=true` and an `ANTHROPIC_API_KEY`.

## 2. The processing

| Item                    | Entry                                                                                                                                                                                                                                                            |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Purpose                 | Fill in the shop, date, amount and category of a self-employed or rental expense from its receipt. The person checks and saves it                                                                                                                                |
| Data subjects           | Flump account holders who turn it on, and anyone named on a receipt they choose                                                                                                                                                                                  |
| Data sent               | The receipt file, whole, and whether the expense is self-employed or rental. A receipt can show a name, an address, part of a card number, and what was bought, which can point to health or other special category data. No user id, email or file name is sent |
| Recipient               | Anthropic, PBC (Claude API), `claude-haiku-5-5` (`receipt-read.service.ts`)                                                                                                                                                                                      |
| Location                | Reading: United States (`inference_geo: "us"`, `receipt-read.client.ts`). A PDF is first sent whole to Anthropic's token counting, so a long one is not read; that call takes no region setting, so its location is **to confirm with Anthropic**                |
| Retention at Anthropic  | Inputs and outputs deleted within 30 days by default; not used for training. The open question in `dpia-ask.md` section 2, about flagged requests, applies here too                                                                                              |
| Stored by Flump         | `receipt_reads`: time, outcome and cost, 13 months. The opt-in, as a `consents` row of kind `ai_receipts`. The file and what was read are not stored by this step                                                                                                |
| Lawful basis (proposed) | Consent (Art 6(1)(a)) for sending the file: a separate opt-in, off by default. Legitimate interests (f) for the daily and cost limits. Special category data that a receipt shows by chance needs an Article 9 view from the solicitor                           |

## 3. Risks and mitigations

| #   | Risk                                                      | Mitigation (built)                                                                                                                                                                                                                                                                                                                                                                     | Residual                                                |
| --- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| R1  | A receipt reaches a third party the person did not expect | The server refuses a file until the person has opted in (403), asks again before a counted PDF is sent to be read, and reads only a file they send for that purpose. On the web a file goes only on a press of "Fill in from receipt", and the first press says what is sent, to whom, where and for how long (`packages/copy/src/receiptReading.ts`). The phone does not offer it yet | Low                                                     |
| R2  | A receipt shows more than the expense needs               | Nothing is cropped or hidden. Only four fields are asked for and kept to a fixed shape (`receipt-read.ts`)                                                                                                                                                                                                                                                                             | Medium: the whole file is sent                          |
| R3  | A wrong amount or category reaches a tax figure           | Nothing is saved by the reading; the person saves the form. A blank is preferred to a guess. Trial of 22 December 2026: amount right on all 40 made-up receipts, category wrong on 2.5%                                                                                                                                                                                                | Medium: real receipts are harder than drawn ones        |
| R4  | Words on a receipt steer the model                        | The answer is held to a schema and checked against fixed lists and ranges; it has no tools and starts no action                                                                                                                                                                                                                                                                        | Low                                                     |
| R5  | Receipt contents in logs or error reports                 | Logs hold an outcome code or an error's class name only                                                                                                                                                                                                                                                                                                                                | Low                                                     |
| R6  | Transfer outside the UK and EU                            | Anthropic's DPA with the UK Addendum, accepted 22 November 2026                                                                                                                                                                                                                                                                                                                        | Low, or none if receipts are read in London (section 4) |
| R7  | Cost runaway or misuse                                    | 40 receipts a person a day and 3 at once, 40 requests an hour, and a daily spend cap for everyone                                                                                                                                                                                                                                                                                      | Low                                                     |

## 4. Owner decisions

1. Where receipts are read: the US through Anthropic, as built, or London through Amazon Bedrock, which needs an AWS account and Amazon as a new processor.
2. Confirm the lawful bases, and the Article 9 point, with the solicitor.
3. Approve a privacy notice version that describes receipt reading, and new words for the Connect AI line that says AI never sees receipts.
4. Confirm where Anthropic counts tokens (section 2, Location).
5. Sign below.

## Sign-off

| Role  | Name    | Date | Decision   |
| ----- | ------- | ---- | ---------- |
| Owner | (owner) |      | Not signed |
