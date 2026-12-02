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

> **Database made before December 2, 2026 (including the shared AWS RDS one)?** Run `db/migrations/002-field-sync.sql` once in the Query Tool. It adds four columns the field app needs and keeps all your data. It is safe to run twice. `npm run db:check` tells you if it is still needed.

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
- **Two versions, pick one:** a field officer can **Fix** a report that is waiting or was sent back (`PUT /api/field/entries/:uuid`). Staff can also **Correct the numbers** on the admin entry page. Every change adds 1 to the entry's `version`. If both changed the same report, the phone shows the two versions side by side (differences highlighted) and the officer taps **Keep mine** or **Keep office**. In preview mode, fixing the sample "Home repair – Kukum" report shows this screen.

How it stays light on data: photos are shrunk on the phone to about 150 KB, the app's files are cached after the first visit, and the GPS uses low-accuracy mode to save battery.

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
2. Store the DB username/password in **Secrets Manager**, and set them as Beanstalk environment properties: `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL=true`. Also set `SESSION_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `GOOGLE_MAPS_API_KEY`, `REQUIRE_MFA=true`.
3. Zip the project **without** `node_modules` and `.env`, and upload it to a load-balanced Node.js environment across 2+ AZs.
4. Add your custom domain (Route 53) and an ACM certificate on the load balancer's HTTPS listener.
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

## Client requirements covered

- Results on the public site are **calculated** from approved field entries, with an as-of date (`lib/results.js`)
- Review before publishing: admin approves/rejects each field entry
- Consent for each person, guardian required for children, withdraw → photos come off the site at once
- Lite CRM: types, statuses, owners, notes, filters, repeat submitters matched by email, CSV export (admins only), flag after 5 business days with no reply
- Spam protection (hidden honeypot field + rate limit) on the contact form
- Accessibility: skip link, labels on every field, visible focus, alt text, color contrast (aim: Lighthouse 95+)
- Low bandwidth: no web fonts, compressed images (home page well under 1 MB), lazy-loaded photos

## Placeholders to fill before launch

Search the views for `[` to find them: contact person name/role, board members, money breakdown %, annual report links. Sample projects in `seed.sql` are marked **(sample)**. The privacy policy is a draft for SRCA to approve.

## Not built yet (from your MoSCoW board)

- Auto-reply and staff email alerts, AI draft replies: **Won't Have** this version.
- Changing photos in a fix: a fix changes the numbers, date and note; the photos stay as sent.
- Site management with drafts/version history for page text (pages are EJS templates today).
- CSRF tokens: cookies are `SameSite=Lax`, which blocks most cross-site form posts. Add a CSRF package if your instructors require it.
