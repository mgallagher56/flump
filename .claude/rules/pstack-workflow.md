# Which workflow skill to use when

These are this repo's own copies of pstack skills, which the owner asked for in the regular workflow (23 December 2026) and approved Claude starting (24 December 2026). Start one with the Skill tool. Models come from `pstack-models.md`. Where a skill and `AGENTS.md` or `.agents/rules/` differ, the repo wins.

| Skill                    | Copy of                              | Use it when                                                                                                                                             |
| ------------------------ | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `flump-mode`             | `poteto-mode`                        | a task writes or changes code, or asks how the code behaves. It is the default way of working                                                           |
| `design-first`           | `architect`                          | a new area, module or shared type has no shape to copy in the repo                                                                                      |
| `what-could-break`       | `blast-radius`                       | a change touches money or tax figures, sign-in, privacy, migrations or a shared package, before the PR opens                                            |
| `hard-review`            | `interrogate`                        | a large or risky PR only, because it runs three reviewers. It does not replace the independent review, because it looks only for faults a run can prove |
| `stop-repeats`           | `correct`                            | the owner or a reviewer corrects the same mistake a second time                                                                                         |
| `maintain-web-checks`    | `maintain-verification-skill`        | a web area is added or changes how it is used, and before a launch                                                                                      |
| `maintain-formal-checks` | `maintain-formal-verification-skill` | the command in a skill's "Coverage record" lists commits, and before a launch                                                                           |
| `trim-agent-rules`       | `no-prose`                           | agent rules are being rewritten or have grown. Never on product docs or legal text                                                                      |

pstack's own skills, apart from its set-up skill, are marked `disable-model-invocation`: only a person can start one, by typing `/pstack:<name>`. An approval in words does not start it. Do not read its `SKILL.md` and follow the steps as a way round the mark. If one of them would help, say which and why, and carry on without it.

Never use `make-bot-ui`: it is for Cursor and Grok Bot only, and it installs networking software with `sudo`.
