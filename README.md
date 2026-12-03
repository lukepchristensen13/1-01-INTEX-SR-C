# SRCA – Solomon Rise & Care Association

The website, staff admin site and offline field app for the Solomon Rise & Care Association.

| | Link | Who it's for |
|---|---|---|
| **Public website** | https://srcasolomons.org/ | Donors, funders, universities, partners |
| **Admin site** | https://srcasolomons.org/login | SRCA board and staff (admin, editor, viewer) |
| **Field app** | https://srcasolomons.org/field/ | Field officers in the Solomon Islands, on Android phones |

This README is the starting point for anyone taking over the system. The first half covers **using** it. The second half covers **running and changing** it.

---

## How it fits together

```
Field officer's phone ──(syncs when there's signal)──▶  Admin site: staff review each entry
                                                              │ approve
                                                              ▼
Donors and partners ◀── Public website: results, pillar pages and impact map
        │                    are calculated from APPROVED entries only
        └── contact form ──▶ Admin site: Inquiries (lite CRM + AI triage) ──▶ staff reply personally
```

- Every number on the public site is **calculated from approved field entries**, with an "as of" date. Nobody types results into a page.
- Nothing a field officer records goes public until a staff member approves it.
- Photos and stories only show if the person (or a guardian, for children) gave consent. Withdrawing consent takes them down at once.

---

## Part 1: Using it

### Staff roles

| Role | Can do |
|---|---|
| **Viewer** | See everything in the admin site, change nothing |
| **Editor** | Review field entries, manage inquiries, projects, public info and the university board |
| **Admin** | Everything an editor can, plus staff accounts, CSV exports, deleting, releasing university funding and the audit log |
| **Field** | Uses the field app only |

### First login (staff)

1. Go to https://srcasolomons.org/login and sign in with the email and temporary password an admin gave you.
2. Open **Two-step login** in the menu. Scan the QR code with an authenticator app (Google Authenticator or Microsoft Authenticator) and enter the 6-digit code.
3. From then on, sign in with your password **and** the code. Eight wrong passwords lock the account for 15 minutes. You are logged out after 30 minutes of no activity, with a 2-minute warning first.

### Everyday staff tasks

The full step-by-step guide, written for non-technical staff, is **[docs/admin-guide.md](docs/admin-guide.md)**. In short:

| Task | Where | What to know |
|---|---|---|
| **Approve field entries** | Field entries → *Pending* | Check numbers, photos and consent, then **Approve** or **Reject** with a reason. *Reviewer checks* point out likely typos, repeats and blurry photos. Wait for "3 of 3 photos received" before approving. |
| **Take a photo or story down** | Open the entry → *Consent* → **Withdraw** | It leaves the public site immediately. |
| **Handle inquiries** | Inquiries | Filter by type, status, pillar, owner or AI flag. **Overdue** means it has been New for 5 business days. Assign an owner, move the status, add notes and extra contacts. |
| **Use AI triage** | Open an inquiry → *AI Triage Suggestions* | Suggests type, pillars, likely value, spam and an owner. Press **Use these suggestions**, fix anything wrong, then **Save**. Nothing changes until you save, and spam is never deleted automatically. |
| **Reply to someone** | Your own email | The website emails **staff** (new-inquiry and assignment alerts), never the person who wrote in. |
| **Export the CRM** (admins) | Inquiries → set filters → **Export CSV** | Every export is recorded in the audit log. |
| **Update the public site** | Public info, or Projects & Businesses | Edit, then **Save Draft**. An editor or admin presses **Publish** to make it live. **Version history** can restore any earlier version. |
| **University project board** | University board | Post a problem, score applications against the rubric, approve a team, add milestones, release funding when each progress report arrives. |
| **Add or remove staff** (admins) | Staff accounts | Add a person with a temporary password (10+ characters). Set leavers to **inactive**. Use **Reset two-step login** for a lost phone. |
| **See who did what** (admins) | Audit log | Every login, change, review, export and field sync. |

### Field app (for field officers)

1. On the Android phone, open **https://srcasolomons.org/field/** in Chrome **while there is signal**, and log in with a *field* account.
2. Chrome menu **⋮ → Add to Home screen / Install app**. From then on it opens like a normal app.
3. Record a visit, people served, business metrics or a story. GPS is captured automatically. Add photos, and record consent for every person shown (a guardian for children). Notes and spoken consent can be recorded by voice.
4. **No signal is fine.** Entries save on the phone and send themselves when signal returns. Photos upload one at a time and pick up where they left off if the signal drops. Nothing is ever saved twice.
5. **Data saver:** turn on *Send photos and voice on Wi-Fi only* to keep phone data costs down. The report still goes right away; photos and voice wait for Wi-Fi.
6. **Shared phones:** each officer logs in once and picks a 4-number PIN, then uses **Switch person**. Every report is credited to whoever recorded it.
7. If an officer and the office both change the same report, the phone shows both versions side by side and the officer picks **Keep mine** or **Keep office**. Nothing is lost silently.
8. **Lost or stolen phone:** an admin opens Staff accounts → that person → **Sign out of phones**.

A script for testing it end to end (10 entries in airplane mode) is in [docs/field-app-acceptance-test.md](docs/field-app-acceptance-test.md).

### The public website

| Page | What's there | Where it comes from |
|---|---|---|
| Home `/` | Mission, pillars, headline results, photos | Results from approved entries |
| About `/about` | History, board, legal status, partners | Admin → Public info |
| Our work `/our-work/...` | One page per pillar: goals, projects, photos, stories, results | Public info + approved entries |
| Impact map `/impact-map` | Map of projects and businesses, plus a table version | Approved entries (locations rounded to about 1 km to protect families) |
| Our businesses `/businesses` | Each business: what it does, people employed, start date, progress | Projects & Businesses |
| Accountability `/accountability` | Where the money goes, reports, governance documents | Public info → money and documents |
| Get involved `/get-involved/...` | Donor, university and business paths ending at a pre-filled form | |
| University board `/university` | Open problems for student teams to apply to | University board |
| Contact `/contact` | Named contact people and the inquiry form | Public info → contact people |

Every page has a **Listen** button that reads it aloud, works on slow connections (each page stays under 1 MB), and meets WCAG 2.2 AA. See `/accessibility` and [docs/accessibility-and-performance.md](docs/accessibility-and-performance.md).

---

## Part 2: Running and changing it

### What it's built with

Node.js 18+ · Express · EJS templates · Knex · PostgreSQL · Google Maps JavaScript API · Amazon SES (staff email) · AWS Elastic Beanstalk + RDS, behind CloudFront at `srcasolomons.org`.

```
index.js            starts the server: sessions, security, routes
db/knex.js          the one place the app connects to Postgres
db/schema.sql       creates every table (fresh database only)
db/seed.sql         sample data, marked "(sample)"
db/migrations/      safe, add-only database changes
lib/                business logic: results, login + MFA, AI triage, email, audit log, drafts and versions
routes/public.js    public pages, contact form, staff login
routes/admin*.js    admin site
routes/api.js       JSON API for the field app and map pins
views/              EJS pages (public, admin/, partials/)
public/field/       the field app (installable PWA, works offline)
public/js/, css/    site scripts and styles
brand/              logo files and the brand guide (SRCA owns all rights)
docs/               guides, runbook and decision records
```

### Run it on a laptop

**Just look at the screens (no database):**

```bash
npm install
npm run preview
```

Open http://localhost:3000. Every page shows sample data, any email and password logs in, and nothing is saved.

**Run it for real:**

1. Copy `.env.example` to `.env` and fill it in (see the table below). To use a local database instead of AWS, create a database called `srca` in pgAdmin and run `db/schema.sql`, then `db/seed.sql`, in the Query Tool.
2. `npm run db:check` should say **Connected** and list every table as **OK**.
3. `npm start` (or `npm run dev` to restart on save).
4. Website at http://localhost:3000, admin at `/login`, field app at `/field/`. The first admin account is created from `ADMIN_EMAIL` and `ADMIN_PASSWORD` the first time the app starts.

> **Never run `schema.sql` against the live database.** It deletes everything. Use `npm run db:migrate` instead.

### Settings (`.env` locally, Beanstalk environment properties live)

| Setting | What it does |
|---|---|
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL` | Database connection. Live values come from Secrets Manager. `DATABASE_URL` overrides them if set |
| `SESSION_SECRET` | Long random string that signs login cookies |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | The first admin account, created on first start |
| `REQUIRE_MFA` | `true` makes every staff member set up two-step login (keep `true` live) |
| `PUBLIC_URL`, `TRUST_PROXY_HOPS` | Live site address and proxy count (`https://srcasolomons.org`, `2` behind CloudFront) |
| `GOOGLE_MAPS_API_KEY` | Impact map. Without it the page shows a list instead |
| `MAIL_FROM`, `STAFF_ALERT_EMAIL`, `SES_REGION` | Staff email alerts. See [docs/email-dns-setup.md](docs/email-dns-setup.md) |
| `SBD_TO_USD` | Exchange rate for the "≈ US$" next to Solomon dollar amounts. Update now and then from cbsi.com.sb |
| `TRANSCRIBE_AUDIO`, `TRANSCRIBE_MODEL` | AI transcripts of voice notes, made on the SRCA server |
| `PHOTO_PRIVACY_CHECK`, `PHOTO_CHECK_MODEL` | Keeps photos private if AI sees a person the officer said wasn't there |

The AI features (inquiry triage, transcripts, photo check) all run **on SRCA's own server**. No inquiry, recording or photo is sent to an outside AI company. Details: [docs/ai-triage.md](docs/ai-triage.md).

### Shipping a change

1. Make a branch, commit, push, and open a pull request.
2. A teammate reviews and clicks **Merge**.
3. GitHub **Actions → Deploy to AWS** runs automatically (2–5 minutes). A green check means it's live. No one needs an AWS login to ship code.
4. **If the change added a file to `db/migrations/`**, run `npm run db:migrate` once from a laptop whose `.env` points at the live database. It only adds what's new and is safe to re-run.

Changes to only `docs/`, `brand/` or `.md` files don't trigger a deploy. Setup details: [docs/auto-deploy.md](docs/auto-deploy.md).

### Keeping it running

The full list is in **[docs/runbook.md](docs/runbook.md)**. The most common tasks:

| Situation | What to do |
|---|---|
| Is the site up? | Open https://srcasolomons.org/health, then check the environment's health in Elastic Beanstalk |
| Site down or slow | Runbook → *The site is down or slow* |
| Staff member lost their phone | Admin → Staff accounts → **Reset two-step login** (and **Sign out of phones** for a field officer) |
| Need to undo data loss | RDS keeps daily backups and can restore to any second in the last 7 days. Runbook → *Backups and restore* |
| Change the database password or Maps key | Runbook has a section for each |
| Remove the sample data before launch | Runbook → *Replace the sample data* |
| Monthly check-up | Runbook → *Security housekeeping* |

### Accounts SRCA owns

SRCA should hold the login for each of these, so the system doesn't depend on any student:

- **AWS account**: Elastic Beanstalk, RDS database, Secrets Manager, SES email, CloudFront
- **Domain** `srcasolomons.org` (Porkbun) and its DNS records
- **Google Cloud project** for the Maps key
- **GitHub repository** (this one), including the deploy secrets

Monthly costs for each paid service are in [docs/running-costs.md](docs/running-costs.md).

---

## Before launch: things SRCA should confirm

These were filled in from the client deck and brief. Confirm or correct them in **Admin → Public info**:

- Board titles (Corey and Janis Lindley, co-founders; Devin Lindley, board member, finance) and partner descriptions (World Vision is marked "in discussion").
- Contact people (Corey Lindley for donors and partners, the Honiara office for projects).
- **Where the money goes:** the 2026 amounts start at $0. Enter the real figures when the accounts close.
- The four PDFs on the Accountability page (impact snapshot, governance summary, consent and safeguarding policy, how we count results). The consent policy is a draft for board approval.
- Remove the sample projects, entries and stories (marked **(sample)**).
- Run one test restore of the database and record it in the runbook.

## Known limits

- The website doesn't email people who submit the form. Staff reply personally from their own email.
- Corrections to field entries save directly, without the draft-and-publish step that public info uses.
- A fix to a field entry changes the numbers, date and note. The photos stay as sent.
- A child's consent records the guardian's name but not a separate guardian yes/no or date.
- Repeat submitters are linked by email on each record, not merged into one contact.
- Cookies are `SameSite=Lax`, which blocks most cross-site form posts. There are no separate CSRF tokens.
- The contact form's rate limit is held in memory, so it resets when the server restarts.

## All documentation

| Doc | For |
|---|---|
| [admin-guide.md](docs/admin-guide.md) | Staff: every admin task, step by step |
| [field-app-acceptance-test.md](docs/field-app-acceptance-test.md) | Testing the field app offline |
| [runbook.md](docs/runbook.md) | Technical: health, deploys, backups, outages, housekeeping |
| [auto-deploy.md](docs/auto-deploy.md) | How merges deploy themselves |
| [https-cloudfront.md](docs/https-cloudfront.md) | Domain and HTTPS setup |
| [email-dns-setup.md](docs/email-dns-setup.md) | SES and the SPF, DKIM and DMARC records |
| [ai-triage.md](docs/ai-triage.md) · [ai-triage-accuracy.md](docs/ai-triage-accuracy.md) | How AI triage works and how accurate it is |
| [threat-model.md](docs/threat-model.md) | Security risks and how they're handled |
| [accessibility-and-performance.md](docs/accessibility-and-performance.md) | Accessibility and slow-connection testing |
| [build-vs-buy.md](docs/build-vs-buy.md) | Why the CRM, site management and email were built this way |
| [running-costs.md](docs/running-costs.md) | Monthly costs |
| [google-play-docs/docs/google-play-later.md](google-play-docs/docs/google-play-later.md) | Putting the field app in the Play Store later (optional) |
| [brand/README.md](brand/README.md) | Logo files and how to use them |
