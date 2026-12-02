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
- **Voice and spoken consent:** in a report, take a photo of a person, answer YES, then tap **🎤 Record them saying YES** and have them say yes; tap again to stop. On the last screen tap **🎤 Record a voice note** and describe the visit. After sending, the admin entry page plays both under **Voice recordings** (staff only).
- **Shared phone:** tap **👥 Add a person to this phone**, choose your PIN, and log in a second field account; they choose a PIN too. In airplane mode, each person saves a report, using **👥 Switch person** and their PIN in between. Turn airplane mode off: in **Admin → Field entries** each report shows the right person under "recorded by".
- **Data saver:** turn on **📶 Send photos and voice on Wi-Fi only** on the home screen. Turn off Wi-Fi so the phone uses mobile data, and save a report with a photo. The report sends, and the home screen says the photo waits for Wi-Fi. Turn Wi-Fi on: the photo sends. **Data used this month** shows the total (about 2 MB for 10 reports with photos). A phone with no SIM card can't show this part; use the laptop counter instead.
