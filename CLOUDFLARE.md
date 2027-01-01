# Cloudflare production deployment

This branch is the Cloudflare production variant. The Lovable source remains on `main`; do not merge this branch into `main` when returning to Lovable.

## Runtime architecture

- TanStack Start SSR and server functions run on Cloudflare Workers.
- Static assets are served by Workers Static Assets through the Cloudflare Vite plugin.
- Supabase is the only application database/auth provider: project `okgmokxndszzsugqlypm`.
- Browser code uses the publishable key only.
- Server-only administrative operations use `SUPABASE_SERVICE_ROLE_KEY` from a Worker secret.

## Required GitHub Actions secrets

Configure these in repository Settings → Secrets and variables → Actions:

- `CLOUDFLARE_API_TOKEN`: token with permission to deploy Workers scripts.
- `SUPABASE_SERVICE_ROLE_KEY`: service-role/secret key for the target Supabase project.

Never put the service-role key in source code, Vite variables, or browser bundles.

## Deploy

Pushing to `cloudflare-production` runs `.github/workflows/deploy-cloudflare.yml`:
1. install dependencies,
2. typecheck,
3. build the TanStack Start Worker and assets,
4. set the service-role Worker secret,
5. deploy Worker `app`.

The public Supabase URL and publishable key are configured in `wrangler.jsonc` and Vite build variables.

## Return to Lovable

Continue using the `main` branch and Lovable project. The Cloudflare-specific Vite config, Wrangler config, Worker runtime bindings, and deployment workflow are isolated on `cloudflare-production`. Do not merge this branch into `main` unless intentionally migrating the Lovable workspace too.
