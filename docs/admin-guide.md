# SRCA admin guide

For SRCA staff. No technical knowledge needed. The admin site is at **https://YOUR-DOMAIN/admin** (staff login link at the bottom of every page).

## Roles
| Role | Can |
|---|---|
| **Viewer** | See everything in the admin site, change nothing |
| **Editor** | Review field entries, manage inquiries, projects, public info and the university board |
| **Admin** | Everything an editor can, plus staff accounts, CSV exports, deleting, releasing university funding and the audit log |
| **Field** | Uses the field app only (no admin site) |

## 1. Log in and turn on two-step login
1. Go to **Staff login**, enter your email and password.
2. First time: open **Two-step login** in the menu. Scan the QR code with an authenticator app (Google Authenticator, Microsoft Authenticator) and type the 6-digit code.
3. From then on, log in with your password **and** the code from the app.
- 8 wrong passwords lock that email for 15 minutes.

## 2. Approve a field entry (results come only from approved entries)
1. **Field entries** → *Pending*.
2. Open an entry. Check the numbers, the note, the photos, and that **every person shown has consent** (a guardian for children).
   - **Voice recordings**: press play to hear the field officer's voice note, or a person saying YES to sharing their photo ("Spoken consent"). Recordings are for staff only and never appear on the public site.
   - **Reviewer checks** at the top of an entry point out things worth a second look: a number far from the project's usual (often a typo), the same report sent twice, a location far from the project, or photos that are dark, blurry or reused. The *Checks* column on the Field entries list shows how many. They are advice: you decide.
   - **Photo privacy check:** if a photo says "AI saw a person · Private", the officer said no one was in it but the AI thinks someone is. Look at the photo. If no one can be recognised (far away, back of the head), choose **No one can be recognised: allow**. Otherwise choose **Keep private**. Until you decide, the photo never appears on the website.
   - Under each recording is an **AI transcript**, written on SRCA's own server a minute or two after the recording arrives. It is a draft: Pijin in particular comes out as rough English. Listen to check anything important, and use **Correct the transcript** to fix it (your name is shown as the person who corrected it).
   - Money is in Solomon dollars, with the US dollar amount next to it for donor reports (the rate is set by `SBD_TO_USD`, see the runbook).
   - If it says "2 of 3 photos received" (or voice recordings), the rest are still on the phone. Wait for them before approving.
3. Click **Approve**, or **Reject** with a short reason (the field officer sees it in the app).
- Approved entries update the home page, pillar pages and impact map straight away, with that day as the "as of" date.

## 3. Withdraw consent (take a photo or story down)
Open the entry → in *Consent* click **Withdraw** next to the person. Every photo from that entry and its story come off the public site immediately.

## 4. Handle an inquiry
1. **Inquiries** lists every message from the contact form. Filter by type, status, pillar, owner or **AI flag** (likely high value, possible spam, type may be wrong). An **Overdue** badge means it has been New for 5 business days with no reply.
2. Open one. The **AI Triage Suggestions** box suggests the type, pillars, likely value, whether it's spam, and an owner, with the reasons under **Why these suggestions**.
   - Press **Use these suggestions** to copy them into the form, change anything that's wrong, then **Save Changes**. Nothing changes until you save.
   - Whatever you save is logged next to the suggestion. The **AI Triage Accuracy** card at the bottom shows how often the suggestions were kept.
   - Possible spam is never deleted automatically. Check it, set **Spam Check** to Spam and close the record.
3. Assign an **owner**, move the **status** (New → Contacted → In conversation → Partner/Donor → Closed) and add **notes**.
4. **Other Contacts on This Record**: add extra people (e.g. a foundation's finance contact) with **Add a contact**.
5. If the same email has written before, the other messages are listed so you can see the history.
6. The record also shows what they told us on the form: support offered, giving range (donors and funders) and university and program.
7. **Emails** on the record lists the alerts the website sent to staff: one to the team inbox when the inquiry arrived, and one to whoever you assign as owner. If one says **Failed**, the reason is shown underneath; **Try again** resends it. The website never emails the person who wrote in: reply to them yourself from your own email.

More detail on how triage works and what data it uses: `docs/ai-triage.md`.

## 5. Export the CRM (admins)
**Inquiries** → set filters → **Export CSV**. Opens in Excel or Google Sheets. Every export is recorded in the audit log.

## 6. Publish an update to the public site (no developer needed)
**Public info** → open a section → change the text → **Save Draft**. The website does **not** change yet.
1. A yellow **Draft** label marks every waiting change, and a banner at the top counts them.
2. An editor or admin checks the draft and presses **Publish**. Now it's on the website. (**Discard** throws the draft away.)
3. **Version history** under each item lists every published version, who published it and when. **Restore this version** copies an old version into a draft; publish it to put it back.
4. **Projects & Businesses** works the same way: new projects and business profiles appear on the website and in the field app once published.
- **Pillar pages:** tagline, goals (one per line) and photo.
- **Board & leadership**, **Partners** (use *in discussion* for unconfirmed partnerships), **Contact people** (the first one also shows on the home page).
- **Where the money goes:** enter each category's amount for the year; untick *Estimate* when the accounts are final.
- **Reports & governance documents:** fill in title/type/year, choose a PDF and click **Upload**. It's saved as a draft; press **Publish** to put it on the Accountability page. Untick *Published* to take one down.
- To hide anything without deleting it, untick **Show on site** / **Published**.

## 7. University project board
1. **University board** → *Post a new problem* (title, pillar, summary, details, funding, apply-by date). It appears on the public board at once.
2. When teams apply, open each application, **score every rubric line** and save. Each reviewer scores separately; the list shows the average.
3. **Approve** the best team. The problem switches to "Team selected".
4. Add the team's **milestones** (title, due date, amount), then email the team lead the **private progress link** shown on the page.
5. When the team posts a progress report, the milestone shows *Report received*. An admin reads it and clicks **Release funding**, then sends the payment as normal.

## 8. Staff accounts (admins)
**Staff accounts** → add a person with a temporary password (10+ characters) and the right role. To remove someone, set them **inactive** (their history stays). If someone loses their phone, use **Reset two-step login**.
- **Field phones**: the *Phones* column shows how many phones a person is signed in to the field app on. Several officers can share one phone: each logs in once and picks a 4-number PIN, then taps **Switch person**. **Lost or stolen phone**: tick **Sign out of phones** and Save (changing their password does the same). Reports already saved on that phone wait until the person logs in there again; nothing is lost and nothing is sent under someone else's name.

## 9. Audit log (admins)
**Audit log** shows every login (and failed login), change, review, export and field-app sync: who, when, what and from where. Filter by action, person or date, or export it.

## Before sign-off: the 3 tasks an SRCA staff member does alone
1. Publish an update (section 6).
2. Approve a field entry (section 2).
3. Export the CRM (section 5).

## Deleting records (admins only)
Admins can permanently delete a **field entry** (with its photos, voice notes and consent records), a **project**, a **staff account**, a **university problem** or a **team application**. Each asks you to confirm and is recorded in the audit log.
To protect SRCA's records, a delete is refused when other records depend on the item, and the message says what to do instead:
- A project with field reports: set it to **Inactive**.
- A staff account with history (reports, reviews, inquiries): set it to **Disabled**. You can't delete your own account.
- A university problem teams have applied to: set its status to **closed**.
- A team application whose funding has been released: **decline** it.
To keep a field entry on record but off the website, **reject** it instead of deleting it.
