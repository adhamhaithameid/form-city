#!/usr/bin/env bash
# Regenerate the Linux visual baselines in the official Playwright image, the same OS as CI.
# It works on a copy inside the container, so the host node_modules stay untouched.
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION=$(node -p "require('./apps/web/node_modules/@playwright/test/package.json').version")
docker run --rm --ipc=host -v "$PWD":/src -w /src "mcr.microsoft.com/playwright:v${VERSION}-noble" bash -c '
  set -euo pipefail
  mkdir /work
  tar --exclude=node_modules --exclude=.git --exclude=build --exclude=.svelte-kit --exclude=test-results -cf - . | tar -xf - -C /work
  cd /work
  corepack enable
  CI=1 pnpm install --frozen-lockfile
  cd apps/web
  CI=1 pnpm exec playwright test visual --update-snapshots
  cp -f e2e/visual.test.ts-snapshots/*-linux.png /src/apps/web/e2e/visual.test.ts-snapshots/
'
