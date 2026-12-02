# Field app acceptance test (record this for the demo)

**Goal:** 10 reports with photos made in airplane mode all reach the office when the phone gets signal: no lost reports, no duplicates.
**Time:** about 15 minutes. **You need:** an Android phone (Samsung), the app on HTTPS (AWS), a `field` login and an admin login.

## Before you start
1. Run `npm run db:migrate` on the database once (see README section 1). Already done on the shared AWS database.
2. On a laptop, open **Admin → Field entries** and write down how many entries there are now.
3. On the phone, open the field app URL in Chrome, log in, then **⋮ → Add to Home screen**. Open the app from the home screen icon.
4. Start the phone's screen recorder: swipe down twice from the top → **Screen recorder** → **Start**.

## Record
1. Turn on **airplane mode**. The app's top bar says **No signal**.
2. Close the app and open it again from the icon. It still opens (it works with no signal).
3. Make **10 reports**, each with **1–2 photos**. Mix the kinds: water, house repair, school, business.
   - For at least one photo with a person, answer **YES** to sharing and type their name.
   - The home screen counts up: **"10 saved on phone"**.
4. Open **My reports**: all 10 show **📱 On phone**.
5. Turn **airplane mode off**. Wait. The home screen shows **Sending…** then **All reports sent**.
6. Stop the screen recording.

## Check (laptop)
1. **Admin → Field entries**: exactly **10 more** entries than you wrote down.
2. Open two of them: each shows its photos and **"All photos received"**.
3. Turn airplane mode on and off once more on the phone, then refresh: still exactly 10 more (no duplicates).

## Optional extra demos
- **Photo resume:** make a report with 3 photos in airplane mode. Turn airplane mode off and, after a second, back on. My reports shows **"1 of 3 photos sent"** (or similar). Turn it off again: the rest send, and the admin page shows 3 photos, not 4 or 5.
- **Two versions:** on the phone in airplane mode, open **My reports → Fix** on a report that is waiting, change the number, **Save**. On the laptop, open the same entry → **Correct the numbers** → change it differently → **Save correction**. Turn airplane mode off on the phone: it says **"1 report waiting for you to choose"** and shows both versions. Tap **Keep mine** or **Keep office**.
