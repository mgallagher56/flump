# Every tax year a monthly record runs into has its bill shown (24 December 2026)

Income entered as "£2,000 a month from February 2025" counted in 2025/26 and 2026/27, but 2025/26 was missing from Self Assessment's list of years and from the tax pot, so the bill due next was the one left out. The owner chose "Yes, fix it".

- **Cause:** the years on offer came from each record's start date alone, while a monthly record counts in every month until it ends.
- **Rule:** the years that count as having records are the current one, any year a record is dated in, and any year up to the current one in which a record counts. Year by year and the tax pot show these; the picker offers every supported year up to now (PR 1646). The sums do not change, only which years are shown.
- **Years after the current one** are never added because a record runs on. Years before 2020/21 stay out, as the engine does not support them.
- **A figure given once a year** counts in the year of its date only, whatever its end date (E23 D16).
- **The rule has one home**, `availableTaxYears` in `packages/finance-engine/src/self-assessment-page.ts`: Year by year and the tax pot use it on web and phone.

## Copying a record that runs on

Copying "£2,000 a month from February 2025" into 2025/26 ended the original on 31 March 2025 and started the copy in February 2026, so ten months counted nowhere.

- **Cause:** the copy moved the original's start date by whole years, even when the original was still running.
- **Rule:** the copy of a monthly record that runs past the year it is copied from starts on 6 April of the later year, and the original ends on the 31 March just before. An end date still ahead is kept.
- **A record that counts in March of the year copied from** is treated as carrying straight on: its copy starts on 6 April of the later year and ends on its 31 March. Copying ends the original on 31 March, so without this a second copy, or a retry on the phone after a lost answer, started months late. A record that truly stopped in March copies as twelve months; the person can edit the copy. Decided by an independent Fable decider.
- **A record that ends before March of the year copied from** moves its end by whole years. It starts on 6 April too if it was already running when that year began.
- **Copying into an earlier year** ends the copy on the 31 March of that year and leaves the original alone. Records already counted in that year are not offered. A record that starts on 1 to 5 April ends the copy on 5 April, never before its start.
- **With the box unticked** both records count, as the box says: "End the earlier records on 31 March 2025, so nothing counts twice".
- **The rule has one home**, `packages/finance-engine/src/copy-tax-year.ts`: the website's and the phone's copy form both use it.
