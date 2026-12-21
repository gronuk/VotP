# Workflow

## Branches
- `main` is always releasable. Nobody commits to it directly.
- Work happens on `feature/<what>` or `fix/<what>`, then a pull request into `main`.
- A pull request must pass **CI** (syntax checks and contract tests on a local Worker) before merging.

## Environments
| | dev | production |
|---|---|---|
| Worker / DB | `votp-dev` / `votp-dev` | `votp` / `votp` |
| Deployed when | every merge to `main` | a `v*` tag, after manual approval |
| Secrets | `wrangler secret put TEST_TOKEN --env dev` | `wrangler secret put TEST_TOKEN` |

## Everyday flow
    git switch -c feature/my-change
    ...edit, then: cd cloud && npm test
    git add -A && git commit -m "Describe the change"
    git push -u origin feature/my-change      # open a pull request
    (merge) -> dev deploys automatically; try it with the extension pointed at dev
    git switch main && git pull
    git tag v0.3.0 && git push origin v0.3.0  # approve the run in GitHub -> production

## Database changes
Never edit an existing file in `cloud/migrations/`. Add the next one (`0002_description.sql`).
Migrations only go forward and are applied in order, once each. Prefer additive changes
(new column or table) so the previous Worker version keeps working with the new database.

## Undoing things
| Problem | Fix |
|---|---|
| Bad change on a branch | Discard the branch |
| Bad change merged to `main` | `git revert <commit>` in a new PR (history is kept) |
| Bad release, code only | `cd cloud && npx wrangler rollback` (previous Worker version, seconds) |
| Bad release, then fix properly | revert on `main`, tag a new `v...` |
| Bad data or migration | D1 Time Travel: `npx wrangler d1 time-travel info votp`, then `restore votp --timestamp=<time>` (restores the WHOLE database; window is 7 days on the free plan) |
| Before a risky migration | `npx wrangler d1 export votp --remote --output=backup.sql` |

## One-time setup
1. GitHub repo, then Settings > Branches: protect `main` (require pull request and the `test` check).
2. Settings > Environments: create `dev` and `production`; on `production` add yourself as required reviewer.
3. Cloudflare dashboard > My Profile > API Tokens > "Edit Cloudflare Workers" template (scope it to your account).
4. Repository secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`. Environment `dev` secret: `DEV_TEST_TOKEN`.
5. Repository variables: `DEV_API_BASE` = `https://votp-dev.<subdomain>.workers.dev/votp`, `PROD_API_BASE` = `https://votp.<subdomain>.workers.dev/votp`.
