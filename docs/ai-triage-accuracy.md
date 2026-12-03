# AI triage accuracy test

Run on 2026-12-03 with **AI + rules (model: Xenova/all-MiniLM-L6-v2)**.
Re-run any time with `npm run triage:eval`; this file is rewritten.

The test set is 30 realistic inquiries (`scripts/triage-eval-set.json`): 26 genuine ones across all six types, including 6 where the person picked the wrong type on the form, plus 4 spam messages. Each was labeled by hand with the answer a staff member would give.

## Results

| What triage suggests | Correct | Notes |
|---|---|---|
| Inquiry type (26 genuine) | **24 / 26 (92%)** | Just trusting the form would score 20 / 26 (77%). Triage fixed 4 wrong picks and broke 0. |
| Pillars, exact match (26) | **22 / 26 (85%)** | Useful (right pillar, nothing wrong added): 22 / 26 (85%) |
| Likely value (26) | **23 / 26 (88%)** | High / medium / low |
| Spam (all 30) | **28 / 30 (93%)** | Caught 2 of 4 spam; 0 genuine messages wrongly flagged |

Suggested owner is not in this test because it depends on who is on staff and who handled past inquiries. It is measured live: every time staff save a record, their choice is logged next to the suggestion, and the Inquiries page shows the running accuracy for all five suggestions.

## Where it was wrong

| # | Message | Expected | Triage said |
|---|---|---|---|
| 1 | Hi! My husband and I served a mission in Honiara years ago and want… | donor; education; medium | donor; education; low |
| 3 | We are planning to give $2,500 at the end of the year. Which projec… | donor; basic-needs; medium | donor; basic-needs; high |
| 4 | Can I pay for one family's water tank? How much does one cost? | donor; basic-needs; low | other; basic-needs; low |
| 7 | The Kerr Foundation funds WASH programs in Melanesia. Our next gran… | funder; basic-needs; high | funder; none; high |
| 11 | Our church humanitarian committee has funds set aside for cyclone r… | funder; basic-needs; high | other; basic-needs; low |
| 12 | Our social innovation club wants to partner with you on a project t… | university; none; medium | university; education; medium |
| 20 | I lead corporate social responsibility at a Salt Lake software comp… | business; none; high | business; jobs; high |
| 22 | I'm a retired accountant and could help your Honiara team with book… | volunteer; jobs; low | volunteer; none; low |
| 28 | CONGRATULATIONS!!! YOUR ORGANIZATION HAS BEEN SELECTED FOR A GRANT … | spam | funder; none; high |
| 30 | hello dear, i am looking for friendship and maybe more, please what… | spam | other; none; low |

## What this means for staff

- Triage is a starting point, never the decision. Every suggestion is shown with its reasons, and nothing changes until a person saves the record.
- Spam is flagged, not deleted, so a false alarm costs a few seconds, not a lost donor.
- The live accuracy on the Inquiries page will tell SRCA, over the first months, which suggestions to trust and which to tune.
