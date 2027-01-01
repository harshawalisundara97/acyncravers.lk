# CI/CD

Everything runs from `main`. No branch or pull request is needed anywhere.

| Workflow | Starts | Does |
|---|---|---|
| [CI](../.github/workflows/ci.yml) | Push to `main`, except commits that change only documents; or by hand | Four jobs side by side: lint, types and unit tests · production build · database tests, and whether the migrations match `schema.prisma` · browser test of a full order. `npm ci` refuses a lock file that does not match |
| [Package security](../.github/workflows/security.yml) | Mondays, when `package-lock.json` changes, or by hand | Fails on high or critical advisories in shipped packages |
| [Deploy to Production](../.github/workflows/deploy.yml) | **By hand only** | Checks, deploys to Vercel, verifies |

GitHub emails the person who pushed when a run fails. A failed browser test keeps its report for 7 days under the run's artifacts. CI uses made-up settings and needs no secrets.

Pushing does not deploy: Vercel is not connected to GitHub.

## Deploying

The deploy workflow has **never been run**; it needs the setup below. It stops unless:

1. someone typed `deploy production`,
2. CI passed on that exact commit (after a documents-only commit, run CI by hand first),
3. no migration is waiting. It never migrates: that is done by hand first, with a backup, following [DATABASE_RELEASE_PLAN.md](DATABASE_RELEASE_PLAN.md).

Then it deploys and checks that the home page, shop, sign-in and `robots.txt` answer, and that the daily job refuses strangers.

### One-time setup (owner)

GitHub → Settings → Environments → **New environment** `production`. Add yourself as required reviewer and allow only `main`. Put these in the environment, not in the repository's general secrets:

| Name | Kind | Value |
|---|---|---|
| `VERCEL_TOKEN` | Secret | Vercel → Account settings → Tokens, limited to the team, with an end date |
| `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | Secret | From `.vercel/project.json` on the computer that has deployed before |
| `MIGRATION_STATUS_DATABASE_URL` | Secret | Direct Neon address of a **read-only** database user. It only reads the list of applied migrations |
| `PRODUCTION_URL` | Variable | `https://` address of the live site, without a slash at the end |

The app's own settings stay in Vercel: [LAUNCH_CHECKLIST.md](LAUNCH_CHECKLIST.md) section 2.

### Roll back

Vercel → Deployments → the previous one → **Instant Rollback**, or `npx vercel rollback`. Leave the database alone: old code works with the newer tables. More cases: [DATABASE_RELEASE_PLAN.md](DATABASE_RELEASE_PLAN.md#if-something-goes-wrong).

## Changing the workflows

- Actions are pinned to a commit, with the version in a comment. Update both together.
- Logs are public. Never print an address, token or customer data.
- There is no Dependabot, because it works through branches and pull requests. Look for updates when the weekly check fails.
- In a `main` ruleset, never require pull requests or status checks: both block direct pushes.
