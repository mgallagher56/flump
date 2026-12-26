# App colours for Flump Plus (25 December 2026)

The owner asked: "Maybe we can allow the user to choose if they want a different color". From the mock-ups they picked "Yes, all six colours": a person on Flump Plus picks Mint, Sky, Violet, Rose, Honey or Stone in Settings and gets a "Plus" tag by the logo. Everyone else stays on mint.

Later that day, shown the built colours, the owner said: "the yellow and grey colors don't look great, let's replace them and add a last option to use a colour wheel/selector to pick any colour in a similar style to the existing options". Cobalt and Orchid replace Honey and Stone, and "Your own" is the last option.

What follows, chosen by Claude:

- **A colour changes the brand parts only:** links, outline buttons, the focus ring, in light the page and its cards, the headline card and dark mode's main buttons. Chart, status, account and logo colours never move, so orange still means debt.
- **Every colour passes the same contrast pairs as mint**, in light and dark. `packages/tokens/src/appColours.test.ts` runs the whole list on each.
- **Dark mode's headline card is a deep card in the picked colour**, as dark as mint's teal one, with the same off-white figure. The mock-up drew a bright one.
- **When Plus ends, the app goes back to mint and the choice is kept**, as Home's own charts do. The server says whether to show it (`plusLook`), so web and phone follow one rule.
- **The colours are a stylesheet of their own.** Only somebody who has picked one, or who opens the choice in Settings, downloads it. The shared stylesheet, which every page loads, does not carry it.
- **Null means mint**, so going back to mint never needs Plus. An AI connection can never change the colour.
- **Any colour stays easy to read.** Flump keeps the hue and strength of the person's own colour and sets how light each shade is itself, because contrast depends on that alone (`packages/tokens/src/ownColour.ts`). `ownColour.test.ts` runs the whole contrast list all the way round the wheel. So a very dark or very pale pick shows as a clearer shade of the same colour, and the picker says so.
- **Their own colour is saved as "#rrggbb"** in the same column, and its stylesheet comes from an address of its own (`/app-colour/`), so no page's script carries the sums.
- **It saves from a button, not on each move of the wheel.** The named colours still save at once.
- **It ships behind the `appColours` switch, off for everyone**, and shows only where `plus` is on too.
- **The phone app follows the same choice.** It takes the colour from the profile and stores nothing new, so signed-out pages are mint. A phone page has no logo, so the tag sits under Profile in More, and by the logo in a tablet's menu. The home screen widgets stay mint.
