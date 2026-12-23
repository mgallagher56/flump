# Rules in the style of Dune (23 December 2026)

The owner was "thinking about adding additional rules that are similar to the cursor internal framework Dune", and had asked "Should we just ban comments completely?". A written proposal set out seven steps. Asked how much to build first, the owner chose "Steps 1 to 4".

- **Step 1:** no new code comments, with four allowed kinds (AGENTS.md section 22).
- **Step 2:** eight lint rules with few findings are cleared and then always refused.
- **Step 3:** pages and components do not use React effects directly. Only named hooks do.
- **Step 4:** a feature on the web or the phone imports another only where a map says so.

Not decided yet: replacing central lists with files found by name, one writer for each table, and clearing out old comments. The owner looks at how the first four feel before those.

Comments are not banned completely because two rules on money need them: hand working in tests (AGENTS.md section 14) and the source of a tax figure (`.agents/rules/working_rules.md` section 7).
