> Parked on 2026-12-18. The share engine lives on the `production` branch. See docs/history/cloudflare-sharing.md.

# Deploy

Form City has two parts on Cloudflare:

| Part | Product | Name | URL |
|---|---|---|---|
| Web app (`apps/web`) | Pages (direct upload) | `form-city` | https://form-city.pages.dev |
| Share API (`apps/worker`) | Worker | `form-city-worker` | https://form-city-worker.adhamhaithameid.workers.dev |

The custom domain `form-city.adhamhaithameid.is-a.dev` is a CNAME to `form-city.pages.dev`. The record lives in the is-a.dev register repository (`domains/form-city.adhamhaithameid.json`). The Pages project lists the domain as a custom domain.

Status on 2026-12-20: the is-a.dev pull request 65988 is merged. The domain is `active` in the Pages project, uses HTTPS, and serves the same build as `form-city.pages.dev`. The home page, `/app`, `/changelog`, `robots.txt` and the preview image all answer with status 200.

## Resources

- D1 database `form-city`. Its id is in `apps/worker/wrangler.jsonc`.
- Worker variable `ALLOWED_ORIGIN`: a comma-separated list of the two web origins. It is not a secret.

## First deploy of the Worker

Use Node 24 (`nvm use 24`). Run these commands from `apps/worker`:

```sh
npx wrangler d1 migrations apply form-city --remote
npx wrangler deploy
curl https://form-city-worker.adhamhaithameid.workers.dev/api/health
```

## Deploy the web app

Run these commands from `apps/web`:

```sh
PUBLIC_API_URL=https://form-city-worker.adhamhaithameid.workers.dev pnpm build
pnpm dlx wrangler pages deploy build --project-name form-city --branch main
```

- Do not use `npx wrangler` in `apps/web`. That package has no Wrangler, so npx asks to install one.
- `wrangler pages project create` now makes a Workers project. The `form-city` project was made through the Pages API instead.
- Link previews: `apps/web/functions/c/[id].ts` is a Pages Function. `wrangler pages deploy` finds it because you run the command in `apps/web`. It reads the city title from `GET /api/cities/:id/meta` on the Worker. Set the Pages variable `SHARE_API_URL` (Production) to the Worker origin. Without it, every link shows the default preview. Deploy the Worker first, because the route is new. Check: `curl -s -A Twitterbot https://form-city.pages.dev/c/<id> | grep og:title`.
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
