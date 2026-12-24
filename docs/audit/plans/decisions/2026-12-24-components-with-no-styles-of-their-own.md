# Components with no styles of their own (2026-12-24)

**Open.** Asked by the independent Fable decider who signed the two `knip.json` entries in PR 1653.

The colocation law (`verifyColocatedStructure` in `packages/ui/src/tokens/architecture.laws.test.ts`) wants a `.styles.ts` in every component folder. A component drawn entirely by a shared one has nothing to put there. Seven of them hold an empty file, and knip, which would report it as unused, lists it under `ignore`.

To decide: should the law and knip accept a component that has no styles, so that the seven empty files can go? It loosens a law that covers the primitives, the patterns and six feature areas, so it needs its own change and sign-off.
