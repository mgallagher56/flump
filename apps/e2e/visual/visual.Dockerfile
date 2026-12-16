# The two images the visual regression suite runs in (scripts/visual-docker.sh reads the FROM lines;
# it is not built as one image). They live in a Dockerfile so Renovate bumps them, and Renovate
# groups the Playwright image with @playwright/test: keep the tag equal to apps/e2e/package.json.
# Baselines are only valid from this exact Playwright image, so a bump means regenerating every
# baseline with `bun run test:visual:docker:update` (apps/e2e/README.md "Visual regression").
FROM mirror.gcr.io/library/postgres:18-alpine@sha256:0115267ab5a509022df9319c77be365cef335adb71556c75f60f5360ee247e71 AS postgres
FROM mcr.microsoft.com/playwright:v1.65.2-noble@sha256:d25b33f3d4d72b7cdc149823ebe8ced8df5d9cd2ceb543cfc92e1bfac071d2e5 AS runner
