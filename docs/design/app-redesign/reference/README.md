# App redesign: the reference set

The approved prototype, captured on 2 December 2026, is what every slice of the app redesign is built to and compared against side by side ([PRODUCTION-PLAN.md](../PRODUCTION-PLAN.md), section 0). The images and recordings are not in the repository: the set is reproducible from the prototype branch, and the working copy lives with the lanes.

- **Source**: branch `claude/app-design-prototypes-0a1930` (never merged), commit `08bdad7c5`. The 48 onboarding files at 390 and 1000 wide were retaken from `df9d90fcb`, which changes only the onboarding picture's crop.
- **Working copy**: the full set of 599 files, `reference-final/` with its own README, sits in the redesign lanes' shared notes folder (the coordinator session's side-session notes, under `app-design-prototypes/`). Slices compare against that copy, every height and the motion recordings included.

## What it holds

- **Screens**: 25 screens. Each at 390, 1000 and 1440 wide; 700 and 900 high; light and dark; plus the full page at each width and theme. That is 18 PNGs a screen, captured with reduced motion so nothing is caught mid-move. Home, empty Home, Accounts, an account's page, net worth history, Take-home pay, Debt, Savings, Pension, Budget (the ledger), the monthly check-in open and finished, Settings (Profile and Data), the slide-out menu (390 and 1000 only), the four onboarding steps, the terms screen, the six empty states, the not-found page, a missing account, the stamp icon sheet and the picture sheet.
- **Home trend**: the hero band at 1440, twice size, in five states (`real`, `one`, `gaps`, `flat`, `dip`), light, dark and forced colours.
- **Motion**: 14 WebM recordings at 1440x900, light and dark, with motion allowed: the orb drift on Home and on a section header, the onboarding picture settling, the onboarding step entrance, and hovers on the top bar, the Home section cards and the check-in buttons. Frames of the Home drift once a second, and pairs of shots under reduced motion that show nothing moves.

## Regenerating it

The scripts that made it are in [capture/](capture/). They run against the prototype branch, not main.

1. Check out `claude/app-design-prototypes-0a1930` at `08bdad7c5` in a worktree and run `bun install`.
2. Start five verify-flump stacks from that worktree's root, with `V` for `.claude/skills/verify-flump/scripts/verify-flump`. Each `up` prints a run id: pass it to every later command, as several runs are live at once.

   | Port | State                                  | Set-up                                                                          |
   | ---- | -------------------------------------- | ------------------------------------------------------------------------------- |
   | 5180 | The seeded household                   | `V up --persona everything`                                                     |
   | 5181 | Setup finished, nothing else saved     | `V up --no-seed`, then `V drive <capture>/finish-setup.ts <run-id>`             |
   | 5182 | Terms accepted, onboarding not started | `V up --no-seed`, then `V drive <capture>/accept-terms.ts <run-id>`             |
   | 5183 | Check-in finished this month           | `V up --persona homeowner`, then `V drive <capture>/finish-checkin.ts <run-id>` |
   | 5184 | Terms not yet accepted                 | `V up --no-seed`                                                                |

3. Start the prototype's dev server over each stack: `capture/start-all.sh <web-pid>:5180 <web-pid>:5181 ...`, with each run's `WEB_PID` from `.verify/state/<run-id>/run.env`. It waits for each `/healthz`.
4. From `apps/e2e`, run `bun <capture>/ref-final.ts <out-dir> <group>` for each group: `screens`, `onboarding`, `drawer`, `motion`, `reduced`, `trend`. It skips files that exist, so an interrupted run resumes, and logs to `<out-dir>/_log.txt`. The screens group is long: run it in the background.
5. Stop the dev servers and run `V down <run-id>` for each stack.

The check-in finished state holds only for the month it was recorded in. Captures of production screens use the same script with the `level` and `capture` parameters dropped from its URLs.
