# KrajeInformatyka — Cloudflare production

Production branch for the Nation Dynamics app. This branch runs TanStack Start on Cloudflare Workers with Workers Static Assets and uses Supabase project `okgmokxndszzsugqlypm` for authentication and data.

The original Lovable workspace and its source remain preserved on the `main` branch:
https://lovable.dev/projects/aaff7254-ff04-4b16-9676-22ae61956297

## Cloudflare deployment

See [CLOUDFLARE.md](./CLOUDFLARE.md) for runtime architecture, required secrets and deployment steps.

Pushes to `cloudflare-production` trigger the Cloudflare deployment workflow. Required GitHub Actions secrets:
- `CLOUDFLARE_API_TOKEN`
- `SUPABASE_SERVICE_ROLE_KEY`

## Local development

```sh
npm install
npm run dev
```

For a local Cloudflare Worker runtime, use `npm run preview:cloudflare`.
