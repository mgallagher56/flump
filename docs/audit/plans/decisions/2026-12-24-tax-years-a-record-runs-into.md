# Every tax year a monthly record runs into has its bill shown (24 December 2026)

Income entered as "£2,000 a month from February 2025" counted in 2025/26 and 2026/27, but 2025/26 was missing from Self Assessment's list of years and from the tax pot, so the bill due next was the one left out. The owner chose "Yes, fix it".

- **Cause:** the years on offer came from each record's start date alone, while a monthly record counts in every month until it ends.
- **Rule:** the years that count as having records are the current one, any year a record is dated in, and any year up to the current one in which a record counts. Year by year and the tax pot show these; the picker offers every supported year up to now (PR 1646). The sums do not change, only which years are shown.
- **Years after the current one** are never added because a record runs on. Years before 2020/21 stay out, as the engine does not support them.
- **A figure given once a year** counts in the year of its date only, whatever its end date (E23 D16).
- **The rule has one home**, `availableTaxYears` in `packages/finance-engine/src/self-assessment-page.ts`: Year by year and the tax pot use it on web and phone.
