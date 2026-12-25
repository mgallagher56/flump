# Going self-employed in Plan a change (25 December 2026)

The owner chose to build it on 24 December 2026 ("Build it, but timeline in Flump Plus"). `fable-decider` ruled on the sums and signed the test figures on 25 December 2026, against GOV.UK. The rules and the algorithm are in `docs/audit/plans/plan-a-change-plan.md`, "Going self-employed".

- **April to March stands for a tax year.** A plan has months and no days. A part first year is not scaled up to a full one.
- **Job pay is asked for and never read.** Both fields are needed, and 0 is an answer. The saved salary is often the pay that stops, so filling it in would be a guess.
- **Tax taken from pay comes off after Class 4.** The bill is never below 0. A person who typed more tax than the bill sees no bill, not a refund.
- **Class 4 is held to its annual maximum**, so someone who keeps a job is not shown too much National Insurance.
- **January** is the bill, less payments on account already made, plus the first one for the next year. Only payments inside the plan are saved. The form shows the first later one.
- **An overpayment is stated and never shown as money coming in**, because HMRC may hold it or set it off.
- **The amount to set aside is not saved.** The payments already leave the plan, so saving both would count the tax twice.
- **Student loan repayments are left out**, and the form says so for everyone. The figure is too low for someone with a loan. Adding them needs the owner's decision.
- **No figure where rates are not published.** Scotland's rates for 2027/28 are not, so the form shows the engine's notice.
- **UK only.** The starter is not shown to anyone else.

The conditions wait for the owner's approval as v1.11 of the advice policy. The `plans` switch stays off until then.
