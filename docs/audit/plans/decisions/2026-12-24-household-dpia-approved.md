# The household DPIA is approved (24 December 2026)

The owner answered "approved" on 24 December 2026, naming "DPIA: households and shared finances (E34, slices C3 to C5)". Asked on a card about the risks no control removes (H5), the owner chose "Accept as it stands".

- **What is approved.** Sections 0 to 11 of the [household DPIA](../../../legal/dpia-household.md), with H10, H14 and H17 accepted.
- **What is not.** Addenda 12C to 12F are approved one by one. The same switch opens what they describe, so they are now a launch condition in `apps/backend/src/config/household-gate.ts`. The owner approved 12F later the same day with a limit: each shared retirement estimate is worked out at most once every 30 days. So 12C to 12E remain.
- **The switch.** The same day the owner asked: "Do the privacy notice and cookies page also need to cover households before you switch it on? If so, build that and then turn households on". They do. So a privacy notice and terms that cover households, released and in force, are the other condition. Households stay off until both are met.
