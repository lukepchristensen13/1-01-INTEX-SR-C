# AI inquiry triage

When someone sends the contact form, triage suggests five things for the staff member who picks it up:

| Suggestion | Options |
|---|---|
| Inquiry type | donor, funder, university, business or NGO, volunteer, other (flags when the form's choice looks wrong) |
| Pillars | basic needs, education, jobs and small business |
| Likely value | high, medium, low |
| Spam | possible spam or genuine |
| Owner | the staff member who usually handles that type, or whoever has the fewest open inquiries |

Each suggestion comes with its reasons (for example *Mentions "grant", "proposal"* or *Giving range $5,000 or more*).

## A person approves everything

- Triage only **suggests**. Nothing about the inquiry changes until a staff member saves the record.
- **Use these suggestions** copies the suggestions into the form so staff can check them and press Save. Staff can change any of them first.
- Spam is **flagged, not deleted**. Use the "AI Flag: Possible spam" filter to review and close it.
- Triage never sends anything to anyone outside SRCA. (Draft replies were left out of scope.)

## Which AI service, and what it receives

| | |
|---|---|
| Service | **None outside SRCA.** An open-source sentence-embedding model, [all-MiniLM-L6-v2](https://huggingface.co/Xenova/all-MiniLM-L6-v2) (~23 MB), runs **on SRCA's own server** using transformers.js. It is downloaded once from Hugging Face; after that nothing leaves the server. |
| Data it sees | The **organization name and message** only, after email addresses, phone numbers and links are removed. Not the sender's name, email, phone or country. |
| Beneficiary data | **None.** Inquiries come from donors and partners. Field entries, photos and stories about families are never sent to triage. |
| Second layer | Keyword rules (spam words, links, amounts like "$15,000", grant and university language, the giving range). They run instantly and need no model. |
| Monthly cost | **$0.** No per-use fees. It uses a little of the server's memory (about 100 MB) and well under a second per inquiry. |
| Settings | `TRIAGE_AI=false` turns the model off (rules only). `TRIAGE_MODEL` can point at a different model. |

## If the AI isn't available

- If the model can't load (no internet on first start, not enough memory), triage **keeps working on the rules alone**. The panel says **Rules only** instead of **AI + rules**, and the accuracy card says the model isn't loaded.
- If triage fails completely, the inquiry is still saved and staff handle it by hand, as before. The visitor never waits for triage: it runs in the background after their message is saved.
- Anything that arrived while triage was down is picked up automatically within 2 minutes (background sweep), or staff can re-run it from the record.

## How accuracy is measured

1. **Before launch:** `npm run triage:eval` scores triage against 30 realistic, hand-labeled inquiries (`scripts/triage-eval-set.json`) and writes [ai-triage-accuracy.md](ai-triage-accuracy.md).
2. **After launch:** every time staff save a record, what they chose is logged next to what triage suggested (`triage_reviews` table). The Inquiries page shows the running accuracy for type, pillars, value, spam and owner. A change in a later save is logged as a new decision, so the latest choice counts.

## Database tables

- `inquiry_triage`: one row of suggestions per inquiry (type, value, spam score, suggested owner, reasons, method, model)
- `inquiry_triage_pillars`: the suggested pillars (one row each)
- `triage_reviews`: staff decisions next to the suggestion, with who decided and when
