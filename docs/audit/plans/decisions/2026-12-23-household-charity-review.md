# The household charity review is dropped (23 December 2026)

A specialist charity's review of the household safety design was decision CD7 of the [E34 plan](../E34-shared-finances-research.md), accepted on 17 November 2026, and one of the conditions for switching households on ("Build it gated now", 25 November 2026). Told that choosing a charity was the next step, the owner said on 23 December 2026: "let's not do the charity review".

- **No longer a condition.** It is out of `HOUSEHOLD_LAUNCH_CONDITIONS` in `apps/backend/src/config/household-gate.ts`. `HOUSEHOLD_LAUNCH_CONDITIONS_MET` stays false and only the owner sets it.
- **The pack is set aside, not sent.** [`E34-safety-review-pack.md`](../E34-safety-review-pack.md) stays as the record of the questions nobody has answered.
- **What this leaves.** No specialist has checked the controls against coercion. The [household DPIA](../../../legal/dpia-household.md) says so. H5, the risks no control removes, is now the owner's to answer without that view.
