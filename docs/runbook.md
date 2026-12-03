# Runbook: common technical tasks

For whoever looks after the site. The code is a Node.js (Express) app with a PostgreSQL database on AWS (Elastic Beanstalk + RDS, region us-east-2 / Ohio). Setup and local running are in the main `README.md`.

## Check the site is healthy
- Open `https://YOUR-CLOUDFRONT-ADDRESS/health` (for example `https://d1234abcd.cloudfront.net/health`): it should show `{"ok":true}`. (It doesn't touch the database, so the load balancer can always reach it.)
- AWS console → **Elastic Beanstalk** → environment → *Health* should be **Green / OK**. *Logs* → **Request logs → Last 100 lines** shows recent errors.
- Database: RDS → `srca-db` → *Monitoring* (CPU, free storage, connections).
- From a laptop with `.env` set: `npm run db:check` lists every table as OK or MISSING.

## Deploy a new version
1. Merge the pull request into `main` on GitHub.
2. On a laptop: `git pull`, then `npm ci` and `npm run preview` to click through it.
3. Zip the project **without** `node_modules` and `.env` (or use `eb deploy`), then Elastic Beanstalk → *Upload and deploy*.
4. If the version includes a new file in `db/migrations/`, run `npm run db:migrate` against the AWS database (from a laptop whose IP is allowed in the `srca-db-sg` security group).
5. Check `/health` and click through the home page, admin site and field app.
- **Roll back:** Beanstalk → *Application versions* → pick the previous version → *Deploy*.

## Update the database structure without losing data
`npm run db:migrate` runs each new SQL file in `db/migrations/` once and records it in `schema_migrations`. Never run `db/schema.sql` on the live database: it **deletes and recreates every table**. It's only for a brand-new empty database.

## Add or remove a staff member
Use Admin → Staff accounts (see the admin guide). The first admin is created automatically from `ADMIN_EMAIL` / `ADMIN_PASSWORD` only when no admin exists.

## Someone lost their phone (MFA)
Admin → Staff accounts → their row → *Reset two-step login*. They set it up again at next login.

## Change the database password
1. RDS → `srca-db` → the secret in **Secrets Manager** → *Rotate secret immediately* (or set a new password with *Modify*).
2. Update `DB_PASSWORD` in Beanstalk → *Configuration → Environment properties* (and every developer's `.env`).
3. Beanstalk restarts the app automatically. Check `/health` and log in.

## Change the Google Maps key
Google Cloud console → *APIs & Services → Credentials*. Restrict the key to the site's domain and to the Maps JavaScript API. Put it in the Beanstalk property `GOOGLE_MAPS_API_KEY`.

## Voice-note transcripts (AI, on the server)
Field voice notes and spoken consent get an AI transcript written **on this server** (`lib/transcribe.js`, Whisper via transformers.js). No recording is sent to an outside AI company.
- **Turn on:** Beanstalk property `TRANSCRIBE_AUDIO=true` (and optionally `TRANSCRIBE_MODEL`). Off by default.
- **Model:** `Xenova/whisper-base` (about 80 MB, fine on a 2 GB instance such as t3.small). `Xenova/whisper-small` is more accurate but needs about 4 GB (t3.medium). The model downloads once from Hugging Face after each deploy, the first time a clip arrives.
- **Install size:** the speech libraries are about 380 MB in `node_modules`. Let Beanstalk run `npm install`; don't zip `node_modules` into the upload. They are *optional* dependencies: if they fail to install, the site still runs and transcripts just stay "coming".
- **Check it:** the server log says `Voice transcripts on`. If the model can't download, the admin entry page shows the reason, clips wait (no tries used up), and the server tries again every 5 minutes.
- **A transcript failed** (bad recording): the entry page says so after 3 tries. Staff can type the transcript, or click *Ask the AI to transcribe it again*.
- Pijin is not one of Whisper's languages: it writes the closest English. Transcripts are drafts; the recording is the record.

## Photo privacy check and reviewer checks
- **Reviewer checks** are always on and need no AI download (`lib/review-checks.js`): numbers far from a project's usual (a typo like 600 for 60), the same report twice, GPS more than 25 km from the project, dates in the future, and photos that are very dark, blurry, or the same as another photo (a fingerprint made by `lib/photo-check.js` when the photo arrives). They are advice only.
- **Photo privacy check:** Beanstalk property `PHOTO_PRIVACY_CHECK=true`. An open object-detection model (`Xenova/detr-resnet-50`, about 40 MB) runs **on this server** and looks for people. If it sees someone in a photo the officer said has no one in it, the photo is kept off the public website and flagged on the entry page until a reviewer chooses *allow* or *keep private*. No photo leaves the server.
- The model downloads once after each deploy. If it can't, photos wait (no tries used up) and the server tries again every 5 minutes; the other checks still work.
- Thresholds (dark, blurry, "same photo", 25 km) are at the top of `lib/photo-check.js` and `lib/review-checks.js`.

## Backups and restore
- **Automatic:** RDS takes a daily snapshot and keeps transaction logs, so the database can be restored to any second in the last 7 days (*Backup retention period*, RDS → Modify; we recommend 7).
- **Before risky changes:** RDS → `srca-db` → *Actions* → **Take snapshot**.

### Restore (or test a restore)
1. RDS → **Automated backups** → `srca-db` → *Actions* → **Restore to point in time**. Pick a time.
2. New identifier: `srca-db-restore-YYYYMMDD`. Same VPC, subnet group `srca-public-subnets`, security group `srca-db-sg`, class `db.t4g.micro`, public access **No** unless testing from a laptop.
3. Wait until it's *Available* (about 10–20 minutes). Copy its endpoint.
4. **Test:** point a laptop `.env` `DB_HOST` at the new endpoint and run `npm run db:check`, then `npm run dev` and look at the home page numbers, an inquiry and an entry. Compare them with the live site.
5. **To switch over for real:** change `DB_HOST` in the Beanstalk environment properties to the restored endpoint (or rename instances so the restored one takes `srca-db`).
6. **After a test:** delete the restored instance (*Actions → Delete*, no final snapshot) so it stops costing money.

### Restore test record (fill in before launch)
| Date | Restored to time | Who | Tables OK (`db:check`) | Data matched live site | Restored instance deleted |
|---|---|---|---|---|---|
| Dec 3, 2026 | Automated snapshot `rds:srca-db-2026-12-03-07-45` (Dec 3, 12:45 am MT) | Tate Van Komen | ✅ All 31 tables present; `schema_migrations` 8/8 | ✅ 21 tables identical; 10 differ only by activity after the backup (see notes) | ✅ `srca-restore-test` deleted Dec 3, 4:23 pm MT |

**Notes on the Dec 3, 2026 test**
- Restored with *Snapshots → Restore snapshot* as `srca-restore-test` (db.t3.micro, Single-AZ, same VPC, subnet group `srca-public-subnets`, security group `srca-db-sg`, public access on for the pgAdmin check). Started 3:54 pm MT, available about 15 minutes later.
- Checked in pgAdmin by counting rows in every `public` table on both the restored copy and live `srca-db`.
- Identical (21): application_scores, board_members, consents, contact_people, documents, entry_audio, entry_photos, field_entries (16), fund_allocations, inquiry_contacts, inquiry_notes, milestones, partners, pillars, projects (10), rubric_criteria, schema_migrations (8), team_applications, triage_reviews, university_problems, users (4).
- Different, live vs. restored (activity after 12:45 am: test inquiries, the staff alert email test, logins): audit_log 40/26, content_versions 3/0, email_outbox 4/0, field_tokens 2/0, inquiries 3/1, inquiry_pillars 4/1, inquiry_support_types 1/0, inquiry_triage 3/1, inquiry_triage_pillars 1/0, session 5/4.
- Result: **pass.** The backup restores to a working database holding the data as of the backup time. Screenshots of both query results are kept with the IS 404 deliverables.

## The site is down or slow
1. `/health` fails → Beanstalk *Events* and *Logs*. A bad deploy: roll back (above).
2. Pages say "could not reach its database" → RDS instance stopped or out of storage, wrong `DB_*` properties, or `srca-db-sg` doesn't allow the Beanstalk servers' security group on port 5432.
3. Slow → RDS/EC2 CPU in *Monitoring*. The t4g "burst" instances can run out of CPU credits under heavy load; move up one size (Beanstalk → *Capacity*, RDS → *Modify*).

## Replace the sample data
`db/seed.sql` adds projects and entries marked "(sample)" and 3 sample stories. Before launch, in pgAdmin:
```sql
DELETE FROM field_entries WHERE note LIKE 'Sample story:%' OR project_id IN (SELECT project_id FROM projects WHERE name LIKE '%(sample)%');
DELETE FROM projects WHERE name LIKE '%(sample)%';
```
Then add SRCA's real projects in Admin → Projects, and field staff record them in the app.

## Security housekeeping (monthly)
- Admin → **Audit log**: look for `login_failed` bursts, unexpected `export`s, unknown users.
- Staff accounts: deactivate people who have left.
- RDS security group: only the Beanstalk servers (and, temporarily, named developer IPs).
- Check AWS Budgets and the bill.
