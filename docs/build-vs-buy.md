# Build vs. buy: CRM, site management and email

The brief asked us to compare **building**, **configuring an existing tool**, and **buying** for three parts of the system. Prices checked 2 December 2026.

## What SRCA needs (the deciding factors)
- **Cost:** a young charity funded mainly by one donor. Every recurring fee competes with water tanks and school fees.
- **Few staff, little IT help:** whatever we hand over must be simple to run.
- **Connected data:** results on the public site must come from field data, and inquiries must link to pillars and staff owners. Separate tools mean copying data between them.
- **Solomon Islands conditions:** staff in Honiara use low-cost phones on slow, expensive data.

## 1. Lite CRM (inquiries, donors, partners)

| Option | Example | Cost | Fit |
|---|---|---|---|
| **Build** (what we did) | Inquiries, notes, owners, statuses, filters, CSV in the SRCA admin site | $0 extra (runs on the same server and database) | Inquiries arrive straight from the website form, link to pillars, and sit next to field data and the audit log. Limited to what we built |
| Configure | HubSpot free CRM, connected by a form | $0 for the free tier; paid tiers per seat | Strong CRM, but a second login and a second copy of contacts. HubSpot's 40% nonprofit discount applies only to Professional/Enterprise tiers, and only to nonprofits registered in North America, Australia or New Zealand |
| Buy | Salesforce Nonprofit Cloud | 10 licenses free through Power of Us *if SRCA qualifies*; set-up usually needs a paid consultant | Very powerful, far more than SRCA needs; expensive to set up and maintain |

**Recommendation: build (done).** SRCA's needs are small and specific, it costs nothing extra, and keeping inquiries in the same database is what lets us match repeat submitters, flag slow replies and log exports. **Revisit** if SRCA grows to more than ~5 staff working donors daily or wants email campaigns; HubSpot's free CRM is the natural next step, and our CSV export makes the move easy.

## 2. Site management (editing pages, stories, results)

| Option | Example | Cost | Fit |
|---|---|---|---|
| **Build** (what we did) | Admin > Public info (pillar pages, board, partners, contacts, money, documents) and the field-app review flow | $0 extra | Results are *calculated* from approved field entries, which a page builder can't do. Edits go live instantly from the admin site |
| Configure | WordPress (self-hosted or WordPress.com Business, ~$25/month billed yearly) | $25–40/month plus plugins | Familiar editor and drafts, but results would still need our database, so SRCA would run two systems |
| Buy | Squarespace (from ~$16–19/month billed yearly) | ~$16–49/month | Easy and pretty; no connection to field data, heavier pages on slow connections |

**Recommendation: build.** The client's core rule, that "results come from data staff record, not from text typed into a page", needs a database behind the site; a page builder would sit beside it and double the work. Changes are saved as drafts, published by an editor or admin, and every published version is kept so it can be restored (`lib/content-versions.js`).

## 3. Email (staff alerts)

| Option | Example | Cost | Fit |
|---|---|---|---|
| Build | Run our own mail server | Server time + a lot of upkeep | Emails from a new server usually land in spam. Not sensible |
| **Configure** (recommended) | Amazon SES, sending from SRCA's own domain with SPF, DKIM and DMARC | ~$0.10–0.16 per 1,000 emails (well under $1/month) | Same AWS account as the website, good deliverability once the domain is verified |
| Buy | Mailchimp / SendGrid paid plans | Monthly plans | Good for newsletters; more than SRCA needs for a few hundred staff alerts |

**Recommendation: configure Amazon SES.** The website emails staff only (new and assigned inquiries); automatic replies to the public were left out of scope, and staff reply personally. See `email-dns-setup.md` for the exact DNS records. For a newsletter later, Mailchimp's free tier can import the "newsletter opt-in" list from the CRM CSV.

## Summary
| Part | Decision | Monthly cost |
|---|---|---|
| CRM | Build (done) | $0 extra |
| Site management | Build (done; drafts/versions on the roadmap) | $0 extra |
| Email | Configure Amazon SES | < $1 |
