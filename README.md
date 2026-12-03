# SRCA – Solomon Rise & Care Association

Public website, admin site and an offline Android field app (installable PWA) for INTEX Fall 2026.

**Stack:** Node.js · Express · EJS · Knex · PostgreSQL (pgAdmin 4) · Google Maps · AWS Elastic Beanstalk-ready

```
index.js            the server: starts the app, sessions, security, routes
db/knex.js          THE ONE PLACE the app connects to Postgres
db/schema.sql       creates every table (run in pgAdmin)
db/seed.sql         sample data so the map and numbers aren't empty
lib/results.js      public numbers, calculated from approved field entries
lib/auth.js         login / role checks
lib/totp.js         two-step login (MFA) codes
routes/public.js    public pages, contact form, staff login
routes/admin.js     admin site: dashboard, entry review, inquiries, projects, users
routes/api.js       JSON API for the field app + map pins
views/              EJS pages (Design A "Rise Together")
public/field/       the Android field app (PWA): works with no signal
public/js/map.js    Google Map of the Solomon Islands
```

---

## 0. Just want to see the screens? (no database needed)

```bash
npm install
npm run preview
```
Open http://localhost:3000. Every page shows sample data. Any email/password logs in to the admin site and the field app. Nothing is saved. Press Ctrl + C to stop.

## 1. Connect your database (pgAdmin 4)

1. In pgAdmin, right-click **Databases → Create → Database…** and name it `srca`.
2. Select `srca` → **Tools → Query Tool**. Open `db/schema.sql` and press **Execute (F5)**.
3. In the same Query Tool, open `db/seed.sql` and press **Execute**.
4. Copy `.env.example` to `.env` and fill in the same values you use in pgAdmin:
   ```
   DB_HOST=localhost
   DB_PORT=5432
   DB_NAME=srca
   DB_USER=postgres
   DB_PASSWORD=your_pgadmin_password
   ```
5. Run `npm run db:check`. It says **Connected** and lists every table and column as **OK**.

> **Already have a database with data in it** (like the shared AWS one)? Don't re-run `schema.sql`, which deletes everything. Run `npm run db:migrate` instead: it adds only the new tables and columns from `db/migrations/` (including the field app's photo-resume, two-versions, shared-phone and voice tables, AI triage and content drafts) and is safe to run again.

> Want a teammate's or a cloud database instead? Set `DATABASE_URL=postgres://user:pass@host:5432/srca` in `.env` and it takes priority.

## 2. Run it locally

```bash
npm install
npm start            # or: npm run dev   (restarts when you save)
```

- Website: http://localhost:3000
- Admin: http://localhost:3000/login (uses `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env`; the account is created automatically the first time the app starts)
- Field app: http://localhost:3000/field/

Create a field officer account in **Admin → Staff accounts** (role `field`) to test the phone app.

## 3. Turn on the Google Map

1. Go to https://console.cloud.google.com → make a project → **APIs & Services → Enable APIs** → **Maps JavaScript API**.
2. **Credentials → Create credentials → API key**. Restrict it under **Website restrictions** to `localhost:3000/*` and your real domain later.
3. Put it in `.env`: `GOOGLE_MAPS_API_KEY=...` and restart.

The map opens on the whole Solomon Islands. Pins come from approved field entries only, rounded to village level (~1 km) so no family's home is exposed. Without a key, the page shows a list of projects instead of breaking.

## 4. Try the Android field app

1. Run `npm start` on your laptop and open `http://<your-laptop-IP>:3000/field/` on an Android phone on the same Wi-Fi. (Install-to-home-screen and offline mode need HTTPS or localhost, so they fully work once it's on AWS with HTTPS.)
2. Log in once with a `field` account, then in Chrome: **⋮ → Add to Home screen / Install app**.
3. **Acceptance test:** turn on airplane mode, record 10 entries with photos, turn airplane mode off. They send by themselves. Check **Admin → Field entries**: all 10 are there with no duplicates (each entry carries its own id, so a retry can't double-save). Step-by-step script for recording it on a phone: `docs/field-app-acceptance-test.md`.

How sending works:

- **No duplicates:** every report and every photo gets its own id on the phone. Sending again never saves twice.
- **Photos resume:** the report goes first, then each photo on its own (`POST /api/field/entries/:uuid/photos`). If the signal drops, the phone remembers which photos arrived and carries on from the next one. While photos are still coming, the admin entry page says "2 of 3 photos received".
- **Shared phones:** several officers can use one phone. Each logs in once (with signal) and picks a 4-number PIN; **Switch person** changes who is working with no signal. Each officer gets their own sign-in for that phone (`field_tokens`, sent as the `X-Field-Token` header), so every report is credited to the person who recorded it, even if someone else is holding the phone when it sends. After 30 minutes untouched, a shared phone asks "Who is using the phone?". Lost phone: **Admin → Staff accounts → Sign out of phones**.
- **Voice:** officers can say their note out loud instead of typing, and record each person (or parent) saying YES to sharing their photo. Clips are about 2 KB a second (16 kbit/s Opus), sent after the photos the same resumable way (`POST /api/field/entries/:uuid/audio`), stored in `entry_audio`, and only staff can play them (Admin → entry page). Never public.
- **AI transcripts (server only):** with `TRANSCRIBE_AUDIO=true`, the server writes a transcript of every voice clip in the background, using Whisper (an open speech model) run on the SRCA server with transformers.js. The phones do nothing extra and still work offline; no recording goes to an outside AI company. Staff see the transcript on the entry page as an *AI draft* and can correct it. See `docs/runbook.md` → Voice-note transcripts.
- **Photo privacy check and reviewer checks (server only):** each photo gets a fingerprint and brightness/sharpness check when it arrives; with `PHOTO_PRIVACY_CHECK=true` an open object-detection model on the SRCA server also looks for people the officer said weren't there and keeps those photos private until a reviewer decides. The entry page lists *Reviewer checks* (likely typos, repeated reports or photos, GPS far from the project, blurry/dark photos). See `docs/runbook.md`.
- **Data saver:** a home-screen switch, **Send photos and voice on Wi-Fi only**. On phone data the report itself still goes right away; photos and voice wait for Wi-Fi. The home screen shows the data used this month, and the check screen shows how big the report is before saving.
- **Two versions, pick one:** a field officer can **Fix** a report that is waiting or was sent back (`PUT /api/field/entries/:uuid`). Staff can also **Correct the numbers** on the admin entry page. Every change adds 1 to the entry's `version`. If both changed the same report, the phone shows the two versions side by side (differences highlighted) and the officer taps **Keep mine** or **Keep office**. In preview mode, fixing the sample "Home repair – Kukum" report shows this screen.

**Accessibility (WCAG 2.2 AA):** every public, admin and field app page was checked in December 2026 with axe-core (0 problems on 40 pages), by keyboard only, and at 400% zoom. Highlights:
- **Listen** button on every page and every field app screen: reads it aloud with the device's own voice and highlights each part (`public/js/read-aloud.js`; free, nothing sent anywhere, works offline in the field app).
- The impact map has the same projects as a table; voice recordings have transcripts; scrolling tables can be scrolled by keyboard.
- Admin warns 2 minutes before the 30-minute log-out, with **Stay logged in**.
- Field app keeps keyboard/screen-reader focus in place when a screen updates; the PIN pad works with a keyboard.
- Text contrast meets 4.5:1; links and buttons are at least 24 px; motion is turned off for people who ask for less.
- Public statement and known limits: `/accessibility`. To re-check a page: Chrome DevTools → Lighthouse → Accessibility.

Money: business revenue is entered in Solomon dollars (SBD), the currency the businesses use. Staff pages show the US dollar amount next to it for donors, using `SBD_TO_USD` in `.env` (default 0.1235, the Central Bank of Solomon Islands rate in November 2026; update it now and then).

How it stays light on data: photos are shrunk on the phone to about 150 KB, the app's files are cached after the first visit, and the GPS uses low-accuracy mode to save battery.

**Google Play:** not needed. Staff install the app from the website (Add to Home screen), and updates reach every phone without a store review. If SRCA wants a Play Store listing later, the same app can be wrapped for the store without rewriting it: see `docs/google-play-later.md`.

## 5. Deploy to AWS Elastic Beanstalk (IS 404)

Already set up in the code:
- Reads `PORT` from Beanstalk and runs `npm start` (`Procfile`).
- Reads the database from `RDS_*` variables automatically, or `DATABASE_URL`, with SSL for RDS/Aurora.
- Logins are stored in Postgres (`session` table), so they keep working across multiple servers/AZs behind the load balancer.
- Admin, editor, and viewer sessions expire after 30 minutes of inactivity; field-app sessions keep their 30-day timeout.
- Photos are stored in Postgres, so nothing is lost when Beanstalk replaces a server.
- HTTP is redirected to HTTPS, and cookies are HTTPS-only, when `NODE_ENV=production` (set in `.ebextensions/01-srca.config`).
- Health check page: `/health` (doesn't touch the database).

Steps:
1. Create an RDS PostgreSQL (or Aurora PostgreSQL) database in your VPC (**not** 10.10.0.0/16). Connect pgAdmin to its endpoint and run `schema.sql` + `seed.sql`.
2. Store the DB username/password in **Secrets Manager**, and set them as Beanstalk environment properties: `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL=true`. Also set `SESSION_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `GOOGLE_MAPS_API_KEY`, `REQUIRE_MFA=true`, `PUBLIC_URL=https://srcasolomons.org`, `TRUST_PROXY_HOPS=2`, the email settings in `docs/email-dns-setup.md` (`MAIL_FROM`, `STAFF_ALERT_EMAIL`, `SES_REGION`), and optionally `TRANSCRIBE_AUDIO=true` (AI transcripts of voice notes) and `PHOTO_PRIVACY_CHECK=true` (see the runbook).
3. Zip the project **without** `node_modules` and `.env`, and upload it to a load-balanced Node.js environment across 2+ AZs.
4. Turn on free HTTPS with CloudFront (no domain needed): follow [docs/https-cloudfront.md](docs/https-cloudfront.md). A custom domain can be added later.
5. Add your domain to the Google Maps key's website restrictions.

## What each class requirement maps to

| Requirement | Where |
|---|---|
| IS 402 – SQL script that creates and populates the DB | `db/schema.sql`, `db/seed.sql` |
| IS 403 – professional landing page | `views/home.ejs` |
| IS 403 – login controls staff features | `routes/admin.js` (roles: admin, editor, viewer, field) + MFA |
| IS 403 – logged-in metric | Admin dashboard: entries waiting for review, open inquiries, 5-day no-reply count |
| IS 403 – cookies | Session cookie + `srca_privacy_ok` cookie (privacy notice) |
| IS 403 – external API | Google Maps JavaScript API (`public/js/map.js`) |
| IS 404 – Beanstalk, RDS, HTTPS | Section 5 above |
| Audit log (who changed or exported what) | `lib/audit.js` (automatic for every admin change, export and field sync) + Admin → Audit log |
| University project board | Public: `/university`; admin scoring and milestones: Admin → University board (`routes/admin-extra.js`) |
| Staff edit public info without a developer | Admin → Public info: pillar pages, board, partners, contacts, money, documents |

## Client requirements covered

- Results on the public site are **calculated** from approved field entries, with an as-of date (`lib/results.js`)
- Review before publishing: admin approves/rejects each field entry
- Consent for each person, guardian required for children, withdraw → photos come off the site at once
- Lite CRM: types, statuses, owners, notes, extra contacts per record, filters, repeat submitters matched by email, CSV export (admins only), flag after 5 business days with no reply
- Inquiry form: type, pillars, type of support, giving range (donors/funders), university and program (universities), organization required for organizations, country/state dropdown
- AI inquiry triage: suggests type, pillars, likely value, spam and owner; staff apply or override, every decision logged; runs on SRCA's own server (`docs/ai-triage.md`, accuracy in `docs/ai-triage-accuracy.md`)
- Staff email alerts (Amazon SES): new inquiry → team inbox, assigned inquiry → its owner (`docs/email-dns-setup.md`)
- Drafts and version history: Public info and Projects & businesses changes are saved as drafts, published by an editor or admin, and can be restored
- Spam protection (hidden honeypot field + rate limit) on the contact form
- Accessibility: skip link, labels on every field, visible focus, alt text, color contrast (aim: Lighthouse 95+)
- Low bandwidth: no web fonts, compressed images (home page well under 1 MB), lazy-loaded photos

## Public site and handoff: requirement status

| Requirement | Status | Where |
|---|---|---|
| Home: mission, pillars, headline results, photos | Complete | `/` |
| About: history, board and leadership, legal status, current partners | Complete | `/about` (board and partners from the database) |
| Our work: one page per pillar with goals, projects, photos, stories, results | Complete | `/our-work`, `/our-work/basic-needs`, `/education`, `/jobs` |
| Impact map from approved entries | Complete | `/impact-map` |
| Our businesses: what, people employed, start date, progress to self-sustaining | Complete | `/businesses` |
| Accountability: where the money goes, reports, governance documents | Complete | `/accountability` (amounts entered in Admin → Public info) |
| Get involved: separate donor / university / business paths ending at the pre-filled form | Complete | `/get-involved/donors`, `/universities`, `/businesses` |
| University project board: apply, rubric scoring, milestone funding, progress reports | Complete | `/university` + Admin → University board |
| Contact: named contact people + form | Complete | `/contact` |
| HTTPS, roles, MFA, privacy policy, consent on forms | Complete | |
| Audit log | Complete | Admin → Audit log |
| Threat model | Complete | `docs/threat-model.md` |
| Custom domain | srcasolomons.org (Porkbun) through CloudFront | `docs/https-cloudfront.md` |
| SPF / DKIM / DMARC | Records listed for Porkbun; set up with SES | `docs/email-dns-setup.md` |
| Build vs. buy, running costs | Complete | `docs/build-vs-buy.md`, `docs/running-costs.md` |
| Daily backups | Complete (RDS automated backups) | `docs/runbook.md` |
| Restore tested before launch | **Not complete**: run the test in `docs/runbook.md` and fill in the record | |
| Admin guide, README, runbook | Complete | `docs/admin-guide.md`, this file, `docs/runbook.md` |
| Field app in Google Play | Optional, not needed for launch. Steps documented | `docs/google-play-later.md` |
| Under 1 MB, readable in 5 s on slow 3G, WCAG 2.2 AA checks | Complete (measured) | `docs/accessibility-and-performance.md` |
| Lighthouse screenshot on the live site | **Not complete**: after deploying | |
| Logo (full + icon; color, black, white; SVG/PNG/PDF; editable) and brand guide | Complete | `brand/` |

## Content SRCA should confirm before launch

All placeholder text is gone. These come from the client deck and brief; please have SRCA confirm them in Admin → Public info:
- Board titles (Corey and Janis Lindley, co-founders; Devin Lindley, board member, finance) and partner descriptions (World Vision is marked "in discussion").
- Contact people (Corey Lindley for donors and partners, the Honiara office for projects).
- **Where the money goes**: the 2026 amounts start at $0 and the page says figures will be published when the accounts close. Enter SRCA's real figures.
- The four PDFs in `public/docs/` (impact snapshot, governance summary, consent and safeguarding policy, how we count results). The consent policy is marked as a draft for board approval.
- Sample projects, entries and stories in `seed.sql` are marked **(sample)**; see the runbook for removing them.

## Not built yet (from your MoSCoW board)

- Automatic email replies to the public and AI draft replies: **Won't Have** this version. Staff reply personally; the website only emails staff (alerts).
- Changing photos in a fix: a fix changes the numbers, date and note; the photos stay as sent.
- CSRF tokens: cookies are `SameSite=Lax`, which blocks most cross-site form posts. Add a CSRF package if your instructors require it.
