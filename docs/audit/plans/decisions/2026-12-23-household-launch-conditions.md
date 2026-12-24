# Two household launch conditions are dropped (23 December 2026)

## The charity review

A specialist charity's review of the household safety design was decision CD7 of the [E34 plan](../E34-shared-finances-research.md), accepted on 17 November 2026, and one of the conditions for switching households on ("Build it gated now", 25 November 2026). Told that choosing a charity was the next step, the owner said on 23 December 2026: "let's not do the charity review".

- **No longer a condition.** It is out of `HOUSEHOLD_LAUNCH_CONDITIONS` in `apps/backend/src/config/household-gate.ts`. `HOUSEHOLD_LAUNCH_CONDITIONS_MET` stays false and only the owner sets it.
- **The pack is set aside, not sent.** [`E34-safety-review-pack.md`](../E34-safety-review-pack.md) stays as the record of the questions nobody has answered.
- **What this leaves.** No specialist has checked the controls against coercion. The [household DPIA](../../../legal/dpia-household.md) says so. H5, the risks no control removes, is now the owner's to answer without that view. Asked on a card whether to accept them, the owner chose "Suggest ways to reduce them", then accepted what is left on 24 December 2026 ([decision](2026-12-24-household-dpia-approved.md)).

## The help line

Approved help line wording was decision CD10 and the other such condition. The owner took the line off the screens on 22 December 2026 ("let's avoid writing anything about economic abuse for now"), so it could not be met as written. Asked on a card "Open households without a help line for people under pressure?", the owner chose "Yes, no help line needed".

- **No longer a condition**, and CD10 is reversed: no help line is shown and the advice policy is not amended.
- **What this leaves.** Flump offers a person under pressure no route to help (DPIA H10 and H17).
- **The one condition left** that day in `household-gate.ts` is the owner's signature on the household DPIA. The privacy notice and cookies page must also cover households first (DPIA section 10).
