// Accuracy test for AI inquiry triage (brief: "test accuracy on at least 30 realistic inquiries").
//
//   npm run triage:eval        runs the test and rewrites docs/ai-triage-accuracy.md
//
// Uses the AI model if it can load (first run downloads ~23 MB), otherwise rules only;
// the report says which. Needs no database: owner suggestions depend on live staff data and are
// measured in the admin site instead (Inquiries page > "AI Triage Accuracy").
const fs = require('fs');
const path = require('path');
const triage = require('../lib/triage');

const set = JSON.parse(fs.readFileSync(path.join(__dirname, 'triage-eval-set.json'), 'utf8')).items;
const same = (a, b) => a.slice().sort().join(',') === b.slice().sort().join(',');
const pct = (n, d) => (d ? `${Math.round((100 * n) / d)}%` : '–');

(async () => {
  const rows = [];
  for (const item of set) {
    const r = await triage.analyze({
      inquiry_type: item.form_type, organization: item.organization, message: item.message, giving_range: item.giving_range || null,
    });
    rows.push({ item, r });
  }
  const real = rows.filter((x) => !x.item.spam);
  const spam = rows.filter((x) => x.item.spam);
  const typeOk = real.filter((x) => x.r.type === x.item.type);
  const formOk = real.filter((x) => x.item.form_type === x.item.type);
  const fixed = real.filter((x) => x.item.form_type !== x.item.type && x.r.type === x.item.type);
  const broke = real.filter((x) => x.item.form_type === x.item.type && x.r.type !== x.item.type);
  const pillarsExact = real.filter((x) => same(x.r.pillars, x.item.pillars));
  const pillarsUseful = real.filter((x) => (x.item.pillars.length ? x.r.pillars.some((p) => x.item.pillars.includes(p)) : !x.r.pillars.length) && x.r.pillars.every((p) => x.item.pillars.includes(p)) || same(x.r.pillars, x.item.pillars));
  const valueOk = real.filter((x) => x.r.value === x.item.value);
  const spamOk = rows.filter((x) => x.r.isSpam === x.item.spam);
  const caught = spam.filter((x) => x.r.isSpam);
  const falseAlarms = real.filter((x) => x.r.isSpam);
  const method = rows[0].r.method;
  const model = rows[0].r.model;

  const misses = rows.filter((x) => x.r.type !== x.item.type && !x.item.spam || !same(x.r.pillars, x.item.pillars) && !x.item.spam || x.r.value !== x.item.value && !x.item.spam || x.r.isSpam !== x.item.spam);
  const short = (s) => (s.length > 70 ? `${s.slice(0, 67)}…` : s);
  const list = (a) => (a.length ? a.join(', ') : 'none');

  const md = `# AI triage accuracy test

Run on ${new Date().toISOString().slice(0, 10)} with **${method === 'ai+rules' ? `AI + rules (model: ${model})` : 'rules only (AI model not loaded)'}**.
Re-run any time with \`npm run triage:eval\`; this file is rewritten.

The test set is 30 realistic inquiries (\`scripts/triage-eval-set.json\`): 26 genuine ones across all six types, including 6 where the person picked the wrong type on the form, plus 4 spam messages. Each was labeled by hand with the answer a staff member would give.

## Results

| What triage suggests | Correct | Notes |
|---|---|---|
| Inquiry type (26 genuine) | **${typeOk.length} / ${real.length} (${pct(typeOk.length, real.length)})** | Just trusting the form would score ${formOk.length} / ${real.length} (${pct(formOk.length, real.length)}). Triage fixed ${fixed.length} wrong picks and broke ${broke.length}. |
| Pillars, exact match (26) | **${pillarsExact.length} / ${real.length} (${pct(pillarsExact.length, real.length)})** | Useful (right pillar, nothing wrong added): ${pillarsUseful.length} / ${real.length} (${pct(pillarsUseful.length, real.length)}) |
| Likely value (26) | **${valueOk.length} / ${real.length} (${pct(valueOk.length, real.length)})** | High / medium / low |
| Spam (all 30) | **${spamOk.length} / ${rows.length} (${pct(spamOk.length, rows.length)})** | Caught ${caught.length} of ${spam.length} spam; ${falseAlarms.length} genuine message${falseAlarms.length === 1 ? '' : 's'} wrongly flagged |

Suggested owner is not in this test because it depends on who is on staff and who handled past inquiries. It is measured live: every time staff save a record, their choice is logged next to the suggestion, and the Inquiries page shows the running accuracy for all five suggestions.

## Where it was wrong

| # | Message | Expected | Triage said |
|---|---|---|---|
${misses.map(({ item, r }) => `| ${item.id} | ${short(item.message).replace(/\|/g, '/')} | ${item.spam ? 'spam' : `${item.type}; ${list(item.pillars)}; ${item.value}`} | ${r.isSpam ? 'spam' : `${r.type}; ${list(r.pillars)}; ${r.value}`} |`).join('\n')}

## What this means for staff

- Triage is a starting point, never the decision. Every suggestion is shown with its reasons, and nothing changes until a person saves the record.
- Spam is flagged, not deleted, so a false alarm costs a few seconds, not a lost donor.
- The live accuracy on the Inquiries page will tell SRCA, over the first months, which suggestions to trust and which to tune.
`;
  const out = path.join(__dirname, '..', 'docs', 'ai-triage-accuracy.md');
  fs.writeFileSync(out, md);
  console.log(md.split('## Where')[0]);
  console.log(`Report written to ${path.relative(process.cwd(), out)}`);
  await triage.close();
  process.exitCode = 0;
})();
