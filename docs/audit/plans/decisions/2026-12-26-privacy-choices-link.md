# One "Privacy choices" link in place of two switches (26 December 2026)

The owner asked whether Settings on the website needed its two privacy switches, was offered a banner, a link or both, and chose "No banner, just a small link" (25 December 2026).

- **Count my visits** is now behind a "Privacy choices" link in Settings, under "Data and export". It stays because the privacy notice promises a free way to stop visits being counted. The website keeps its button on the cookies page.
- **Remember scroll position, animations already shown and sections you open or close** is gone, with what it was for. Scroll positions, which illustrations have played and the setup step count are held in the page's memory, so there is nothing to object to. After a reload the browser itself returns to the place. The one loss, accepted: after a reload, Back to an earlier page of Flump opens it at the top.
- **Sections opened or closed** are still remembered, as the theme is: a record of a choice, written only when somebody makes it.
- **The fault behind it:** the web app's routing library also saved scroll positions in the browser. The switch did not control that and the cookies page did not list it. `useScrollPlaces` replaces it.
- **The phone app** keeps "Count my visits" on Settings, Data: it had only that one switch.
