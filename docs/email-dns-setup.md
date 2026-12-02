# Email from SRCA's domain (SPF, DKIM, DMARC)

Auto-replies and staff alerts must come from SRCA's own domain (e.g. `no-reply@srca.org`) and not land in spam. We use **Amazon SES** in the same AWS account as the website. Replace `srca.org` with SRCA's real domain.

## 1. Verify the domain in SES (about 15 minutes, plus DNS time)
1. AWS console → **Amazon SES** → region **US East (Ohio)** → *Identities* → **Create identity** → *Domain* → `srca.org`.
2. Leave **Easy DKIM** on (RSA 2048-bit) and tick **Publish DNS records to Route 53** if the domain is in Route 53. SES creates the 3 DKIM records for you.
3. Under *Custom MAIL FROM domain* enter `mail.srca.org` (this lets SPF line up with SRCA's domain).
4. Wait until the identity shows **Verified**.

## 2. DNS records to have in Route 53

| Type | Name | Value | Purpose |
|---|---|---|---|
| CNAME ×3 | `xxxx._domainkey.srca.org` | `xxxx.dkim.amazonses.com` | **DKIM**: signs every email (SES gives the exact three values) |
| MX | `mail.srca.org` | `10 feedback-smtp.us-east-2.amazonses.com` | Bounces for the custom MAIL FROM domain |
| TXT | `mail.srca.org` | `"v=spf1 include:amazonses.com ~all"` | **SPF**: says SES may send for SRCA |
| TXT | `_dmarc.srca.org` | `"v=DMARC1; p=none; rua=mailto:solomonriseandcare@gmail.com; fo=1"` | **DMARC**: start in report-only mode |

If SRCA also sends ordinary email from the domain (e.g. Google Workspace), add that provider to SPF on the root domain instead of creating a second SPF record, e.g. `"v=spf1 include:_spf.google.com include:amazonses.com ~all"`. A domain may only have **one** SPF record.

## 3. Tighten DMARC after 2–4 weeks
When the DMARC reports show only SES (and SRCA's mail provider) sending, change the record to
`"v=DMARC1; p=quarantine; rua=mailto:solomonriseandcare@gmail.com; fo=1"` and later `p=reject`.

## 4. Leave the SES sandbox
New SES accounts can only email verified addresses. In SES → *Account dashboard* → **Request production access**: describe the use ("automatic replies to people who contact us through our website, and alerts to our staff; under 3,000 emails a month; every sender gave consent on the form").

## 5. Check it works
Send a test from SES → *Identities* → `srca.org` → **Send test email** to a Gmail address, open it, choose *Show original*, and confirm **SPF: PASS, DKIM: PASS, DMARC: PASS**.

## App settings (Beanstalk environment properties)
`MAIL_FROM=no-reply@srca.org` and `AWS_REGION=us-east-2`. Give the Beanstalk instance role permission `ses:SendEmail` for that identity only (least privilege).
