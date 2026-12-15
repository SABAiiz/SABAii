# Northdesk

Private console for report triage, service checks and review history. Deploy it as its own Vercel project with `northdesk` as the root directory and a separate registered domain. The public SABAii build does not include this directory.

## Run the checks

Run `npm ci` and `npm test` in this directory using Node 24. The integration test runs PostgreSQL in-process via PGlite and signs synthetic staff tokens. Run `npx playwright install chromium` and `npm run test:browser` to check the interface on desktop and mobile viewports. Both checks use synthetic data.

## Set up a separate environment

1. Start with a PostgreSQL environment containing the SABAii schema and pg_cron. Run `db/install.sql` and then `db/analytics.sql` as the database owner. These scripts are separate from the SABAii application deployment.
2. Provision a strongly generated password for `northdesk_gateway` and enable login through your database administration channel. The install grants this role only the Northdesk functions. Do not grant it membership in application or elevated roles. Set a small connection limit. Use a TLS-verified direct or session-pooler connection. Confirm the role cannot read the personal application tables directly.
3. Protect the entire registered domain with a Cloudflare Access self-hosted application. Allow only staff identities and require MFA in the identity provider policy. Keep sessions short. Protect hosting-provider aliases and keep the staff domain separate from the student app.
4. Install a private GitHub App with read-only Metadata permission for the single repository `SABAiiz/SABAii`. Verify each staff email maps to the intended GitHub username and numeric account ID. Northdesk checks this mapping and the current repository permission on every page and API request. Accounts need a base `write` or `admin` grant. A revoked grant, missing account or GitHub error blocks access even with an active Access session.
5. Configure these server-side variables in the separate Vercel project. Keep the database connection, GitHub key and staff list in deployment settings.

| Variable | Value |
| --- | --- |
| `NORTHDESK_ORIGIN` | Exact HTTPS origin of the staff domain, without a trailing slash |
| `NORTHDESK_ACCESS_ISSUER` | Exact Cloudflare Access team origin |
| `NORTHDESK_ACCESS_AUDIENCE` | Access application audience tag |
| `NORTHDESK_STAFF` | Comma-separated `email:github-login:github-account-id:viewer` or `email:github-login:github-account-id:moderator` entries |
| `NORTHDESK_GITHUB_APP_ID` | Numeric ID of the GitHub App |
| `NORTHDESK_GITHUB_INSTALLATION_ID` | Numeric ID of the single-repository installation |
| `NORTHDESK_GITHUB_PRIVATE_KEY` | GitHub App private key as multiline PEM |
| `NORTHDESK_DATABASE_URL` | PostgreSQL URL using the dedicated login, with no query parameters |
| `NORTHDESK_DATABASE_CA` | CA certificate in PEM format if the database endpoint requires a custom CA |

## Data and permissions

- Viewer sees aggregate counts, service signals and basic queue rows without report text or account IDs.
- Moderator can open the text excerpt and report details, record the outcome and see review history. Review records the status only. It does not hide content, change a profile or otherwise moderate underlying data.
- Each status change and its history entry commit together. The API rejects stale reviews if a newer report replaces the record. The history keeps the report ID, staff email, result and time.
- Database connectivity, notebook RPC availability and the latest scheduler run indicate distinct states. They do not establish delivery of push notifications or successful account sync.
- Usage shows distinct signed-in accounts per Bangkok day, in 7- or 30-day views. Historical sign-ins come from recorded account events. App activity comes from existing presence calls starting on the day collection is installed. Earlier days have no app-activity value. Activity keeps one deduplication row per account per day and is pruned to 90 days. The console receives only dates and totals.
- Existing SABAii report policies remain in place. Before retiring any separately provisioned legacy report access, confirm who relies on it and migrate their workflows.
