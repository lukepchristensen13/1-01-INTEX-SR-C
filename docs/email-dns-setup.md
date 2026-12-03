# Email from srcasolomons.org (Amazon SES, SPF, DKIM, DMARC)

The website emails **SRCA staff only** (see `lib/mailer.js`). It never emails the public: automatic replies were left out of scope, so staff reply to people themselves.

| Email | To | When |
|---|---|---|
| New inquiry alert | `STAFF_ALERT_EMAIL` (e.g. the SRCA Gmail) | Every new inquiry from the contact form |
| Owner alert | The staff member assigned to an inquiry | When someone else assigns it to them |

Alerts come **from** `alerts@srcasolomons.org` through **Amazon SES**, in the same AWS account and region as the website (**US East (Ohio), us-east-2**). The DNS records live at **Porkbun**, where the domain is registered.

> **Porkbun tip:** in Porkbun's DNS screen the **Host** box is only the part *before* `srcasolomons.org`. If AWS says the name is `abc123._domainkey.srcasolomons.org`, type `abc123._domainkey`. Porkbun adds the domain itself.

## 1. Verify the domain (about 15 minutes plus DNS time)
1. AWS console → **Amazon SES** (region **US East (Ohio)**) → **Identities** → **Create identity** → **Domain** → `srcasolomons.org`.
2. **Use a custom MAIL FROM domain:** tick it, enter `mail`, so it becomes `mail.srcasolomons.org`. Behavior on MX failure: *Use default MAIL FROM domain*.
3. **Easy DKIM**, RSA 2048-bit. Leave "Publish DNS records to Route 53" **unticked** (our DNS is at Porkbun).
4. Create. SES now lists the records below.

## 2. Add these records at Porkbun (Domain Management → srcasolomons.org → DNS)

| Type | Host (what you type at Porkbun) | Answer / value | What it's for |
|---|---|---|---|
| CNAME ×3 | `xxxx._domainkey` (three different ones; copy from SES) | `xxxx.dkim.amazonses.com` | **DKIM**: signs every email so Gmail knows it's really from us |
| MX | `mail` | `feedback-smtp.us-east-2.amazonses.com`, priority `10` | Bounces for the MAIL FROM domain |
| TXT | `mail` | `v=spf1 include:amazonses.com ~all` | **SPF**: says SES may send for us |
| TXT | `_dmarc` | `v=DMARC1; p=none; rua=mailto:solomonriseandcare@gmail.com; fo=1` | **DMARC**: report-only to start |

Wait until the identity shows **Verified** and DKIM shows **Successful** (usually under an hour).

A domain may have only **one** SPF record per name. If SRCA later adds email for people (Google Workspace, Porkbun email forwarding), their SPF goes on the root (Host blank), not on `mail`, so it won't clash.

## 3. Verify the staff addresses (no waiting for AWS approval)
New SES accounts are in a *sandbox*: they can only email addresses that have been verified. Because the website only emails staff, that's all we need:
SES → **Identities** → **Create identity** → **Email address** → enter the team inbox (`solomonriseandcare@gmail.com`) and each admin/editor's email. Each person clicks the link AWS emails them.
The sandbox allows 200 emails a day, far more than SRCA's alerts. Add a new staff member's address the same way when they join. (If SRCA ever wants to email the public, request production access under **Account dashboard** first.)

## 4. Let the website use SES (least privilege)
IAM → **Roles** → the Beanstalk instance role (usually `aws-elasticbeanstalk-ec2-role`) → **Add permissions** → **Create inline policy** → JSON → paste `docs/iam/ses-send-policy.json` (replace `ACCOUNT_ID` with the 12-digit account number). It allows sending **only** with a From address at `srcasolomons.org`, and nothing else in SES. (The resource is `identity/*` because, in the sandbox, SES also checks the verified *recipient* addresses.)

## 5. Website settings (Beanstalk → Configuration → Environment properties)

| Name | Value |
|---|---|
| `MAIL_FROM` | `SRCA Website <alerts@srcasolomons.org>` |
| `STAFF_ALERT_EMAIL` | `solomonriseandcare@gmail.com` (comma-separate several) |
| `SES_REGION` | `us-east-2` |
| `PUBLIC_URL` | `https://srcasolomons.org` |

No password or key goes in these: the server signs in to SES with its role from step 4.
Without `MAIL_FROM` (e.g. on a laptop), alerts are recorded as *Not sent* and printed in the terminal instead.

## 6. Check it works
1. Send a message through `https://srcasolomons.org/contact`.
2. Within a minute, the inquiry's **Emails** list on the admin Inquiries page should say **Sent**, and the alert arrives in the team inbox.
3. In Gmail open the alert → ⋮ → **Show original**: **SPF: PASS, DKIM: PASS, DMARC: PASS**.
4. Assign the inquiry to another staff member: they get an owner alert.
5. If an email shows **Failed**, its error is shown underneath (most often "Email address is not verified": do step 3 for that address). Then press **Try again**.

## 7. Tighten DMARC after 2–4 weeks
When the reports show only SES sending for the domain, change `_dmarc` to `v=DMARC1; p=quarantine; rua=mailto:solomonriseandcare@gmail.com; fo=1`, and later `p=reject`.

## Safety notes
- Alerts go only to SRCA staff; the website never emails the person who wrote in, so the form can't be used to send email to strangers.
- An alert includes only the first 300 characters of the message and a link to the admin site (which needs a login).
