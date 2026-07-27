# Deployment order for v2.1.2

1. Back up the current source repository.
2. Preserve the existing Cloudflare `AUTH_HMAC_SECRET` and `ADMIN_TOKEN` secrets.
3. Install dependencies and run `npm run verify`.
4. Run `npx wrangler deploy`.
5. Confirm `/health`, `/v2/bootstrap` and `/monitor` load.
6. Build and install Windows v2.1.2.
7. Build and install Mobile v2.1.2.

No new Durable Object migration is added because the existing classes and object names are reused. The registry initializes the monitor tables with `CREATE TABLE IF NOT EXISTS`.
