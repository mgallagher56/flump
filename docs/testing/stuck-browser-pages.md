# Why the Storybook run starts Chromium with `--disable-best-effort-tasks`

[`apps/web/vite.config.mts`](../../apps/web/vite.config.mts) passes this flag to the browser that runs the stories. Without it, a page sometimes froze for good and the job ended with "no progress for 300 s" and no failed story (December 2026).

## The fault

It is in Chromium, not in our code or in Vitest. Chromium 160 draws a page in tiles with two groups of workers, one at normal priority and one at low ("best effort") priority. The last step before a new picture may be shown is a small task for the normal group.

1. A low priority worker finishes the last tile, which makes that small task ready.
2. The worker then leaves without waking the normal group. Its code has one way to do that: Chromium asked it to give way at that moment (`CategorizedWorkerPoolJob::Run` in `cc/raster/categorized_worker_pool.cc`).
3. The small task never runs, so the next picture waits for ever.
4. If the page is resized while it waits, the page's main thread waits too, and nothing on the page answers again. Vitest resizes the page when a story file starts after one that used a phone size.

Chromium's own recordings of two freezes on 26 December 2026 show steps 1, 3 and 4, and the worker leaving without the wake-up. That it was asked to give way is read from the code, not recorded.

With the flag, low priority work does not run. A tile that is needed is then drawn by the normal group, which does wake the small task. Tiles that are far off screen are not drawn ahead of time.

## When to take it out

The flag avoids the fault and does not repair it: only Chromium can. When Playwright brings a newer Chromium, repeat the check below without the flag. Take the flag out only if no run freezes.

Run the story files that change the page size, two runs at once on four cores, ten times over. Many runs pass even with the fault, so a few clean ones prove nothing.

```bash
cd apps/web
STORYBOOK=true VITE_SB_THEME=dark bash -c '
  files=$(grep -rl viewport app ../../packages/ui/src ../marketing/src --include="*.stories.tsx" | xargs -n1 basename)
  for pair in $(seq 10); do
    bunx vp test run --project storybook $files & bunx vp test run --project storybook $files & wait
  done'
```

A frozen run stops printing and does not end. Side by side on 26 December 2026: 4 of 6 such runs froze without the flag and 0 of 5 with it.
