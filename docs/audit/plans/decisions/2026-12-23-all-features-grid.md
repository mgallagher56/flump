# A grid of every page, from one button (23 December 2026)

Its look, and the side it opens from on a phone, changed on 24 December: [decision](2026-12-24-header-gap-menu-side-and-grid-look.md).

The owner asked for "an option to show a features grid, like a mini app selector grid, so users can quickly navigate". Shown mock-ups, the owner answered "Build all 4" and "I would make the features grid a full screen modal on most screens, and contained on very large screens".

- **Where it opens.** One icon button in the web app's top bar, signed in, from 1024px, where the bar's links are the only menu. From 768px to 1023px the side menu lists every page (2026-12-23-tablet-side-menu.md). Below 768px the bottom bar's More and the menu button open the same grid. The phone app's More page is the same grid, with the theme switch, Send feedback and Sign out under it. It lists the pages on the tab bar too, so a page has one place whatever the person picked for the bar.
- **What it holds.** Every page the person has switched on, as a stamp over its name, in named groups: Everyday (Home, Accounts and any area with one page), each area, Tools and guides, and Your account. The current page is marked, and a page not open yet says "Coming soon"; the phone app leaves it out, as the app stores ask ([decision](2026-12-23-app-stores.md)).
- **Size.** It fills the screen up to 1799px. From 1800px, wider than laptops, it is a window of its own, 1120px wide.
- **Weight.** The button is on every page and the grid's code loads as the pointer or the focus reaches it. The old top bar menu's code went at the same time, so the first load is no heavier.
- **Why it comes with the tabs.** An area's name opens its first page, so a page in another area would otherwise be two page loads away. The grid keeps it at one, as the menus did.
- **It counts as a step.** The interaction cost check counts the grid as a dialog, so the desktop journey to a page in another area is 3 transitions, where the old menu was not counted (limit 2). Asked, the owner chose "Allow the extra step" over a dropdown on desktop. Page loads have a limit of their own, held at 2.
