## Project architecture
- Keep the unified presentation layer in `src/styles.css` and shared UI primitives; retain existing structural hooks so visual updates cannot alter game operations.
- Route-specific visual changes must preserve handlers, queries, validation, permissions and mutation payloads; the redesign is presentation-only.
- Missile flight presentation uses one SVG coordinate system and shared trajectory for projectile, trail and target to prevent responsive alignment drift.

## Database migrations
- `supabase/migrations/` is the canonical source for Supabase schema changes.
- `drizzle/migrations/` is a historical companion and must not be applied blindly.
- The migration history is incomplete and has overlapping/non-sequential names. Before applying anything to a new Supabase project, reconcile the full schema in dependency order and validate it against a clean database.
- Never run `supabase db push` or any production migration command without explicit approval.
- Keep player activity in one authenticated-layout controller using the guard's validated identity and a server-stamped, owner-scoped SQL heartbeat; this avoids session-read races and device-clock spoofing.

## Deployment
- The application is a TanStack Start server-rendered app hosted and deployed through Lovable.
- Use the Supabase project provisioned for this Lovable project (Lovable Cloud) as the application database and auth provider. Do not hardcode a different Supabase project URL or API key in Vite config.
- Public browser configuration is supplied through Lovable build-time `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` variables; server runtime uses matching `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` values.
- Server-only credentials belong in Lovable Cloud secrets. Never put a service-role/secret key in browser code, Git, or logs.
- Existing account usernames map to the `@nationdynamics.internal` auth email domain in the Lovable Cloud database; preserve that mapping unless a deliberate account migration is performed.
- Do not deploy or change the production database without explicit approval.
