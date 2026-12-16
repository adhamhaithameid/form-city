# Deploy

Form City has two parts on Cloudflare:

| Part | Product | Name | URL |
|---|---|---|---|
| Web app (`apps/web`) | Pages (direct upload) | `form-city` | https://form-city.pages.dev |
| Share API (`apps/worker`) | Worker | `form-city-worker` | https://form-city-worker.adhamhaithameid.workers.dev |

The custom domain `form-city.adhamhaithameid.is-a.dev` is a CNAME to `form-city.pages.dev`. The record lives in the is-a.dev register repository (`domains/form-city.adhamhaithameid.json`). The Pages project lists the domain as a custom domain.

## Resources

- D1 database `form-city`. Its id is in `apps/worker/wrangler.jsonc`.
- R2 bucket `form-city-snapshots`. R2 must be turned on in the dashboard first.
- Worker variable `ALLOWED_ORIGIN`: a comma-separated list of the two web origins. It is not a secret.

## First deploy of the Worker

Use Node 24 (`nvm use 24`). Run these commands from `apps/worker`:

```sh
npx wrangler r2 bucket create form-city-snapshots
npx wrangler d1 migrations apply form-city --remote
npx wrangler deploy
curl https://form-city-worker.adhamhaithameid.workers.dev/api/health
```

## Deploy the web app

Run these commands from `apps/web`:

```sh
PUBLIC_API_URL=https://form-city-worker.adhamhaithameid.workers.dev pnpm build
../worker/node_modules/.bin/wrangler pages deploy build --project-name form-city --branch main
```

- Do not use `npx wrangler` in `apps/web`. That package has no Wrangler, so npx asks to install one.
- `wrangler pages project create` now makes a Workers project. The `form-city` project was made through the Pages API instead.
- To turn monitoring on, also set `PUBLIC_SENTRY_DSN` and `PUBLIC_POSTHOG_KEY` at build time. See `monitoring.md`.

## Order

1. Merge to `main`. Wait for CI to pass.
2. Deploy the Worker if `apps/worker` or a migration changed. Apply migrations before you deploy the code.
3. Deploy the web app.
4. Open the live site. Import the sample. Publish a city and open its share link.

## Roll back

- Web: in the Pages dashboard, open Deployments, then roll back to the previous deployment.
- Worker: run `npx wrangler rollback` from `apps/worker`.
- D1 migrations do not roll back by themselves. Write a new migration that undoes the change.
