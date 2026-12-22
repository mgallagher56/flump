# Pension annual allowance and ISA allowance (E25-T1)

Read with WebFetch for E25-T1. WebFetch summarises pages, so values are as reported by that extraction.

- [AA] https://www.gov.uk/government/publications/rates-and-allowances-pension-schemes/pension-schemes-rates. HMRC per-year table, checked 2026-11-13: £40,000 for 2020/21 to 2022/23, £60,000 from 2023/24.
- [ISA] https://www.gov.uk/individual-savings-accounts. Reported: "In the 2026 to 2027 tax year, the maximum you can save in ISAs is £20,000".

| Figure                   | Year               | Value  | Source | Status                             |
| ------------------------ | ------------------ | ------ | ------ | ---------------------------------- |
| Pension annual allowance | 2023/24 to 2026/27 | 60,000 | [AA]   | VERIFIED                           |
| Pension annual allowance | 2020/21 to 2022/23 | 40,000 | [AA]   | VERIFIED                           |
| ISA allowance            | 2026/27            | 20,000 | [ISA]  | VERIFIED                           |
| ISA allowance            | 2020/21 to 2025/26 | 20,000 | none   | UNVERIFIED: current-year page only |

Capital Gains Tax annual exempt amount (individuals), stated in one line of the Savings page's "Your tax allowances" (`tax-allowances.ts`), never worked with. Read 2026-12-22:

| Figure               | Year    | Value | Source                                          | Status   |
| -------------------- | ------- | ----- | ----------------------------------------------- | -------- |
| Annual exempt amount | 2026/27 | 3,000 | https://www.gov.uk/capital-gains-tax/allowances | VERIFIED |
| Annual exempt amount | 2027/28 | 3,000 | Budget 2026 OOTLAR, Annex A                     | VERIFIED |

The tapered annual allowance (threshold income above 200,000 throughout, and adjusted income above 260,000 from 2023/24 or 240,000 before that) and the money purchase annual allowance are not modelled. Nothing here is owner-signed; no vector covers these keys yet (E25-T2 adds them).
