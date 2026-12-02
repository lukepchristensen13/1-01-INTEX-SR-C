# Automatic deploys (GitHub Actions → Elastic Beanstalk)

Every merge into `main` deploys itself to the live site. The workflow is `.github/workflows/deploy.yml`.

## How the team ships a change

1. Make a branch, commit, push, open a pull request.
2. A teammate reviews it and clicks **Merge**.
3. GitHub → **Actions** tab → "Deploy to AWS" runs (2–5 minutes). Green check = live.

Nobody needs an AWS login to ship code. Pushes that only change `docs/`, `brand/` or `.md` files skip the deploy. To redeploy without a code change: **Actions → Deploy to AWS → Run workflow**.

**What a deploy changes:** only the code. The database, its password (Secrets Manager), the environment properties, the domain and HTTPS certificate stay exactly as they are.

**Database changes are not automatic.** If a PR adds a file to `db/migrations/`, run `npm run db:migrate` once from a laptop whose `.env` points at the AWS database. It only adds what's new and is safe to re-run.

## One-time setup (about 15 minutes, done by whoever owns the AWS account)

### 1. Create a deploy-only IAM user (least privilege)

1. AWS console → **IAM → Policies → Create policy → JSON**. Paste `docs/iam/github-deploy-policy.json`. Name it `srca-github-deploy`.
2. **IAM → Users → Create user** named `github-deploy`. No console access. Attach only the `srca-github-deploy` policy.
3. Open the user → **Security credentials → Create access key → "Application running outside AWS"**. Copy both values (the secret is shown once).

The policy can upload code to Beanstalk's own S3 bucket and roll it out to the existing environment. It cannot read the database, read Secrets Manager, create users, or change networking.

### 2. Add the secrets and settings to GitHub

The repo owner (Luke) does this, since it needs admin rights on the repo: **Settings → Secrets and variables → Actions**.

| Kind | Name | Value |
|---|---|---|
| Secret | `AWS_ACCESS_KEY_ID` | from step 1 |
| Secret | `AWS_SECRET_ACCESS_KEY` | from step 1 |
| Variable | `AWS_REGION` | the region Beanstalk is in, e.g. `us-east-2` |
| Variable | `EB_APP_NAME` | the Beanstalk **application** name |
| Variable | `EB_ENV_NAME` | the Beanstalk **environment** name |

### 3. Test it

**Actions → Deploy to AWS → Run workflow → main**. When it's green, open the site and check that **Application versions** in Beanstalk lists `main-<commit>-run<N>`.

## When something goes wrong

| What you see | What to do |
|---|---|
| "Missing repository variables" | Step 2 isn't finished |
| `AccessDenied` / "not authorized to perform X" | Add action X to the policy in IAM (and in `docs/iam/github-deploy-policy.json`), then re-run |
| "Beanstalk rolled back" or health Red | The new code failed to start. Read the events in the Action log; in Beanstalk → **Application versions**, deploy the previous version to restore the site in about a minute, then fix and merge again |
| Syntax-check step fails | A JS file in the PR doesn't parse. Fix it on a branch; the live site was never touched |

## Security notes

- The access key lives only in GitHub's encrypted secrets, never in the code. Rotate it every few months (IAM → user → create a new key, update the secret, delete the old key).
- Deploys are logged in GitHub (who merged, which commit) and in Beanstalk events.
- Only one deploy runs at a time, so back-to-back merges queue instead of colliding.
