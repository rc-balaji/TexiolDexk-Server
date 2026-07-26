# Free Cloudflare Deployment

## 1. Accounts

Create:

- A free Cloudflare account
- A GitHub repository named `TexiolDexk-Server`

A custom domain is optional. The free `workers.dev` URL is enough for the first Windows and Mobile integration.

## 2. Local deployment

Install Node.js 20 or newer, extract the repository and run:

```bash
npm install
npx wrangler login
```

Create secrets:

```bash
npx wrangler secret put AUTH_HMAC_SECRET
npx wrangler secret put ADMIN_TOKEN
```

Use long random values. Do not commit them.

Verify and deploy:

```bash
npm run verify
npm run deploy
```

Copy the URL printed by Wrangler.

## 3. Confirm the service

```bash
curl https://YOUR-WORKER.workers.dev/health
```

Expected shape:

```json
{
  "status": "ok",
  "version": "2.0.0"
}
```

Then:

```bash
curl https://YOUR-WORKER.workers.dev/v2/bootstrap
```

The initial bootstrap returns Cloudflare's free STUN endpoint and reports TURN as disabled.

## 4. GitHub automatic deployment

Create a Cloudflare API token with permission to edit Workers. Add these GitHub repository secrets:

```text
CLOUDFLARE_ACCOUNT_ID
CLOUDFLARE_API_TOKEN
```

Push to `main` or manually run the deploy workflow.

## 5. Custom domain later

Once the workers.dev deployment is stable, map a custom domain such as:

```text
api.dexk.texiol.com
```

Keep the URL configurable in Windows and Mobile builds. Do not hard-code a temporary workers.dev URL permanently.

## 6. Cost boundary

This Worker is for signalling and presence, not screen relay. It should remain inexpensive for early testing. TURN/video relay can consume significant bandwidth and is a separate production decision.
