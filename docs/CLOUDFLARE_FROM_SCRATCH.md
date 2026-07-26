# Cloudflare setup from scratch

## A. Create the account

1. Open `https://dash.cloudflare.com/sign-up`.
2. Create an account with your email and a strong password.
3. Verify the email message from Cloudflare.
4. Sign in to the Cloudflare dashboard.
5. Open **Workers & Pages**.
6. The free `workers.dev` address is sufficient for Dexk v2 testing; a domain is not required.

## B. Install local tools on Windows

1. Install Node.js 24 LTS/current from the official Node.js site.
2. Open PowerShell and verify:

```powershell
node --version
npm --version
```

3. Extract this repository and open PowerShell inside it.

## C. First manual deployment

The easiest route is the included PowerShell setup script:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup-cloudflare.ps1
```

The script will:

1. Install dependencies.
2. Open the Wrangler browser login.
3. Confirm the signed-in Cloudflare account.
4. Run type-checking and unit tests.
5. Generate `AUTH_HMAC_SECRET` and `ADMIN_TOKEN`.
6. Upload the code and secrets together in the first deployment.
7. Delete the temporary local secrets file.
8. Print the `workers.dev` URL and the admin token.

Store the printed admin token in a password manager. The repository never contains it.

Manual equivalent:

```powershell
npm install
npx wrangler login
npx wrangler whoami
npm run verify
```

Then create a temporary JSON secrets file and deploy with:

```powershell
npx wrangler deploy --secrets-file .\secrets.production.json
```

Delete that temporary file immediately after deployment.

Wrangler prints a URL similar to:

```text
https://texiol-dexk-server.<your-subdomain>.workers.dev
```

## D. Verify the deployment

```powershell
$server = "https://texiol-dexk-server.<your-subdomain>.workers.dev"
Invoke-RestMethod "$server/health"
Invoke-RestMethod "$server/v2/bootstrap"
```

The health response must report version `2.0.1`.

## E. Enable GitHub automatic deployment

After manual deployment works:

1. In Cloudflare, open **My Profile → API Tokens**.
2. Create a token using the **Edit Cloudflare Workers** template.
3. Copy the token immediately.
4. Copy your Account ID from the Cloudflare dashboard.
5. In GitHub repository: **Settings → Secrets and variables → Actions → New repository secret**.
6. Add:

```text
CLOUDFLARE_API_TOKEN
CLOUDFLARE_ACCOUNT_ID
```

7. Run **Actions → Deploy Texiol Dexk Server → Run workflow**.

## F. What the two secrets mean

- `AUTH_HMAC_SECRET`: signs short-lived Dexk access/challenge tokens.
- `ADMIN_TOKEN`: protects future administrative endpoints.

Never commit either value to Git.
