# The two images the visual regression suite runs in (scripts/visual-docker.sh reads the FROM lines;
# it is not built as one image). They live in a Dockerfile so Renovate bumps them, and Renovate
# groups the Playwright image with @playwright/test: keep the tag equal to apps/e2e/package.json.
# Baselines are only valid from this exact Playwright image, so a bump means regenerating every
# baseline with `bun run test:visual:docker:update` (apps/e2e/README.md "Visual regression").
FROM mirror.gcr.io/library/postgres:18-alpine@sha256:0115267ab5a509022df9319c77be365cef335adb71556c75f60f5360ee247e71 AS postgres
FROM mcr.microsoft.com/playwright:v1.66.0-noble@sha256:34fd38488e4367bb217f88795119f8f07eb2822ee8684d7f24d3430945319bbe AS runner
