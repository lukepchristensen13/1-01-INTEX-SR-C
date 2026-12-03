# Threat model (short)

What we protect, from whom, and how. Written for SRCA staff and whoever maintains the site next.

## What we protect
| Asset | Why it matters |
|---|---|
| Families' photos, stories and locations | Beneficiaries, including children, could be identified or exposed |
| Donor and partner contact details (CRM) | Personal data; trust of donors |
| Staff accounts, especially admins | An admin can change or export everything |
| The public results | Donors rely on them being true |
| Database password and app secrets | Full access to all of the above |

## Who might attack, and how
| Threat | Example | What protects against it |
|---|---|---|
| Password guessing | Bot tries thousands of passwords on `/login` | bcrypt-hashed passwords (cost 12); 8 failures per email or connection → 15-minute lockout; every failure in the audit log; **two-step login (MFA)** for staff, which admins can require for everyone (`REQUIRE_MFA=true`) |
| Stolen staff password | Phished admin | MFA code needed as well; admins can deactivate an account or reset its MFA instantly; audit log shows what the account did |
| Too much access | A viewer exports donor data | Roles: viewer (read), editor (change), admin (delete, export, users, release funds, audit log). Checked on the server for every request |
| Spam and form abuse | Bots fill the inquiry or university forms | Hidden "honeypot" field, 5 submissions per hour per connection, server-side validation and length limits |
| Script injection (XSS) | Someone types `<script>` into a form | All output is escaped by the template engine; website fields only accept `http(s)://` links |
| SQL injection | Malicious form input | All database queries are parameterised (Knex) |
| Cross-site request forgery | Another site tricks a logged-in admin's browser into posting a form | Session cookie is `SameSite=Lax` (browsers don't send it on cross-site form posts), `HttpOnly`, and `Secure` in production |
| Clickjacking | Admin site loaded inside a hidden frame | `X-Frame-Options: DENY` |
| Eavesdropping | Public Wi-Fi in Honiara | HTTPS only: HTTP redirects to HTTPS, HSTS header, certificate from AWS Certificate Manager |
| Exposing beneficiaries | Photo shared without permission, or a family's house located | Consent recorded per person (a guardian for children); unapproved or withdrawn items never reach the public site; locations rounded to village level (~1 km) |
| Leaking data to AI services | Inquiry text containing a family's details sent to an AI | All AI models run on SRCA's own server, so no data goes to an outside AI company. Triage only sees the organization and message, with emails, phones and links removed. A person approves every AI output before it leaves SRCA |
| Database exposed to the internet | Port 5432 scanned | Security group allows only the web servers (and named developer IPs during the build). **Before launch: remove developer IPs and turn off public access** |
| Leaked secrets | Password committed to GitHub | `.env` is git-ignored; production passwords live in AWS Secrets Manager and Beanstalk environment properties, never in code |
| Data loss | Accidental delete, bad update | Daily automated RDS backups (7 days); point-in-time restore; restore tested (see runbook); deletions limited to admins |
| Insider misuse | Staff member exports the CRM and leaves | Export is admin-only and every export is logged with who, when and which filters |

## Known gaps (honest list)
- The login lockout is kept in server memory: it resets if the server restarts, and each server counts separately when there are two.
- The field app's own login (`/api/field/login`) does not have the lockout yet (field-app team).
- No automated malware scan of uploaded PDFs; uploads are limited to admins/editors, must start with a real PDF header, and are capped at 8 MB.
- Content edits in Admin > Public info go live immediately (no draft/approval step yet), but each change is in the audit log.
