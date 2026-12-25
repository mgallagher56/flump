# The phone's calculators page (23 December 2026)

The owner asked for the phone app's free calculators page to be redesigned "to make it much nicer too", and answered five mock-ups.

- **One layout.** "I don't like that each section has an extremely different layout. We can make variations on the layouts, but subtle." Four sections: Pay and student loans, Family and shared costs, Debt and borrowing, Home and tax. Each is laid out the same.
- **One picture card a section.** "Maybe the first calculator in each section can use a design similar to the payrise card then the others are more standard cards/rows?" The first tool is a card with an example document; the rest are rows.
- **Faint colour.** "Go much more subtle with the colors." Each picture card is a wash of its tint token over the card's own fill: 34% in light, 38% in dark.
- **Debt is violet.** The owner turned down the apricot wash, which is brown in dark, and approved violet: "Great, that's much better. build it".

What follows from it:

- The page opens with a larger title under a band of four still orbs (`OrbBand`, shared with the terms screen), as in the approved mock-up. It has no bubbles beside the title.
- This page has four tinted cards, two of them violet and rose. It is the one exception to one tinted section a page (STYLE-GUIDE 2.4) and to rule MC1, for the phone's `ToolLeadCard` only.
- The card's bottom edge cuts off the foot of its picture. It is the one exception to never cropping a picture (STYLE-GUIDE 8.3); every word and figure stays in view.
- The picture grows with the card, and from 540 points across it stands beside the words, so a phone set to show more on its screen (about 600 points wide) or a tablet has no empty half card.
- The phone's list has its own order, title and short names (`apps/mobile/src/navigation/toolGroups.ts`). Each tool's own page keeps web's name, and web's list is unchanged.
- The £100,000 tool stays last and never leads a section. The closed student loan or pension tool has a place in its section and shows only once its switch opens.
