# App colours

A person on Flump Plus picks the colour of the app in Settings, and has a Plus tag by the logo. Everyone else has mint.

## Sub-features

- `ac-free` on the free plan every colour but mint waits, beside a link to Flump Plus.
- `ac-pick` a colour saves at once and shows on every page, in light and dark.
- `ac-own` "Your own" opens a colour wheel, and its button saves any colour.
- `ac-tag` the Plus tag by the logo, which leaves a bar too narrow for it.
- `ac-end` when Plus ends the app goes back to mint and the choice is kept.

## How to get to it (user POV)

- Open `Settings`, `General`, `Colour`.

## Driving it with verify-flump

Preconditions:

- Start the run with `V up --admin`. The journey switches `Flump Plus` and `App colours` on from the Rollout page, then gives the account Plus in Settings, Plan. Shipped journey: `V drive app-colours <run-id>`, with the homeowner persona.

- **Free plan.** Sky is disabled and "See Flump Plus" shows.
- **Pick Sky.** `<html>` has `data-colour="sky"`, Home's net worth card is blue, and a reload keeps it.
- **Your own.** Pressing the wheel moves its mark and the sample. "Use this colour" saves `data-colour="#rrggbb"`, from the stylesheet at `/app-colour/rrggbb`.
- **Take Plus away.** The attribute and the tag go. Give it back and Sky returns.

## Gotchas

- The servers keep the list of open areas for up to 30 seconds.
- The colours' stylesheet is linked only where a colour or the choice shows, so a page on mint must have no `app-colours` link.
