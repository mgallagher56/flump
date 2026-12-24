# When to use pstack skills

The owner asked for these in the regular workflow (23 December 2026). Models come from `pstack-models.md`. Where pstack and `AGENTS.md` or `.agents/rules/` differ, the repo wins.

| Skill                                | Use it when                                                                                                                                                                                                                                       |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `poteto-mode`                        | a task writes or changes code. It is the default way of working (owner, 23 December 2026). See below for where the repo differs                                                                                                                   |
| `correct`                            | the owner or a reviewer corrects the same mistake a second time. A new check is a guard change, so it needs sign-off                                                                                                                              |
| `blast-radius`                       | a change touches money or tax figures, sign-in, privacy, migrations or a shared package, before the PR opens                                                                                                                                      |
| `architect`                          | a new area, module or shared type has no shape to copy in the repo                                                                                                                                                                                |
| `hard-review`                        | a large or risky PR only, because it runs three reviewers. It is this repo's copy of `interrogate`, which the owner approved Claude starting (24 December 2026). It can stand as the independent review if its reviewers did not write the change |
| `maintain-verification-skill`        | a web area is added or changes how it is used, and before a launch. Target: `verify-flump`                                                                                                                                                        |
| `maintain-formal-verification-skill` | the command in a skill's "Coverage record" lists commits, and before a launch. Targets: `verify-account-erasure`, `verify-bank-sync`                                                                                                              |
| `no-prose`                           | agent rules are being rewritten or have grown. Never on product docs or legal text                                                                                                                                                                |

In `poteto-mode`, the repo's own rules replace these steps:

- **Merging:** squash merge, as its Shipping playbook says, but only in the coordinator's order. Never merge a release PR, and do not stack PRs.
- **PR descriptions:** this repo's headings and 1,000 character cap, not its own.
- **Models:** no role goes above `medium` effort, whatever its "raise one step" advice says.
- **Acting without asking:** never for what `.agents/rules/working_rules.md` section 6 keeps for the owner, or for anything that cannot be undone.
- **`no-comments` before review:** keep comments that `AGENTS.md` asks for, such as tax sources and hand workings in tests.
- **`cursor-team-kit` skills** (`deslop`, `control-ui`, `control-cli`): not installed here. Use `verify-flump` to prove a web change.

Avoid:

- `make-bot-ui`: for Cursor and Grok Bot only, and it installs networking software with `sudo`.
- `arena` and `swarm` for routine work: they run several agents on one job. Keep them for hard design choices.

Every pstack skill in the table is marked `disable-model-invocation`, so only a person can start it, by typing `/pstack:<name>`. An approval in words does not start it. Do not read its `SKILL.md` and follow the steps as a way round the mark: say which skill would help and why, and carry on without it. A skill that a person started may use the others it names. `hard-review` is ours, so Claude starts it with the Skill tool.
