# The two images the visual regression suite runs in (scripts/visual-docker.sh reads the FROM lines;
# it is not built as one image). They live in a Dockerfile so Renovate bumps them, and Renovate
# groups the Playwright image with @playwright/test: keep the tag equal to apps/e2e/package.json.
# Baselines are only valid from this exact Playwright image, so a bump means regenerating every
# baseline with `bun run test:visual:docker:update` (apps/e2e/README.md "Visual regression").
FROM postgres:18-alpine@sha256:0115267ab5a509022df9319c77be365cef335adb71556c75f60f5360ee247e71 AS postgres
FROM mcr.microsoft.com/playwright:v1.65.1-noble@sha256:1507cbfc550a63a6b7396791ca4f00df17beb56342d2447b3f106c306f525579 AS runner
