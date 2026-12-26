# Short class names in the web app's build (2026-12-25)

The stylesheet every page of the web app loads was 121 bytes under its limit of 47,550 (gzip), with approved work waiting to add to it. The limit is never raised.

**Decision.** Panda names a class after its whole style. In the web app's production build only, a name of 20 or more characters becomes six letters, in the stylesheet and in `css()` alike (`apps/web/server/shortClassNames.ts`). Nothing looks different. That leaves about 3,400 bytes spare. Development, tests, stories and the story pictures keep readable names, and so do the shorter names in the build.

**Options measured on 25 December 2026**

- Short names for the 40 heaviest conditions, by hand: about 300 bytes.
- Panda's own `hash` setting: 919 bytes, because it renames short names too and its names are longer. It also rewrites the generated files on disk, so development and tests would get those names.
- Fewer letters: five would free about 1,000 bytes more, but any two of today's 1,390 names would clash about 1 time in 12. With six it is about 1 in 300, and a clash stops the build and says what to change.

**What stops it going wrong.** The build also stops if Panda writes `css()` another way, or if a selector holds two long class names, because one of them may belong to a library, such as the charts.
