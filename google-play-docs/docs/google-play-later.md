# Publishing the field app to Google Play (later, optional)

The field app does **not** need the Play Store. Staff open the site in Chrome, tap **⋮ → Add to Home screen**, and get an app icon that opens full screen and works with no signal. Updates reach every phone the next time it goes online, with no store review.

A Play Store listing is worth it only if SRCA wants staff to find the app by searching the store, or wants it installed through a managed-phone (MDM) system. If so, the same app can be wrapped for the store. No code needs to be rewritten.

## What it takes

| Item | Details |
|---|---|
| Who owns it | SRCA, not a student or volunteer. Create the Google Play Console account in SRCA's name so it stays with the organization. |
| Account type | **Organization** account. It needs a D-U-N-S number (free from Dun & Bradstreet, can take a few weeks). A *personal* account created after 13 Nov 2023 must first run a closed test with at least 12 testers for 14 days in a row before it can publish. |
| Cost | US $25 one-time registration fee. |
| Domain | The app must be served from SRCA's own HTTPS domain (for example `app.srca.org.sb`). The store app is tied to that domain, so set it up first. |
| Time | About a day of work once the account and domain exist, plus Google's review (usually a few days). |

## Steps

1. **Put the site on SRCA's domain with HTTPS** and check the field app works there: open `https://<domain>/field/`, log in, add it to the home screen, test in airplane mode.
2. **Make the store package with PWABuilder** (free, made by Microsoft): go to pwabuilder.com, enter `https://<domain>/field/`, choose **Android → Generate package**. Use:
   - Package ID: something like `org.srca.field` (it can never be changed later)
   - App name: `SRCA Field`
   - Start URL: `/field/`
   It downloads a `.aab` file (what you upload to Google) and a **signing key**. Store the signing key and its passwords in SRCA's password manager. Losing it means you can't update the app.
3. **Prove you own the domain.** The download includes an `assetlinks.json` file. It must be reachable at `https://<domain>/.well-known/assetlinks.json`. Without it, the app shows a browser address bar at the top. Note: Express's static files skip folders starting with a dot, so add a small route in `index.js`:
   ```js
   app.get('/.well-known/assetlinks.json', (req, res) =>
     res.sendFile(path.join(__dirname, 'public', 'well-known', 'assetlinks.json')));
   ```
   and save the file as `public/well-known/assetlinks.json`. If Google Play signs the app for you (the default), also add the SHA-256 fingerprint shown in Play Console → **App integrity** to that file.
4. **Fill in the store listing** in Play Console:
   - Short and full description, the 512×512 icon (`public/field/icons/icon-512.png`), and 2–8 phone screenshots.
   - **Privacy policy URL**: a public page on SRCA's site. The consent and safeguarding policy in `public/docs/` is a starting point but is still a draft.
   - **Data safety form**: the app collects location (GPS on each report), photos, names of people who gave consent, and staff login details. Data is sent over HTTPS and stored on SRCA's server. It is not sold or shared with advertisers.
   - **App access**: give Google a test `field` login so the reviewer can get past the sign-in screen.
   - Content rating questionnaire and target audience (adults, staff only).
5. **Upload the `.aab`** to the **Internal testing** track first, install it on a staff phone from the test link, and repeat the airplane-mode test in `docs/field-app-acceptance-test.md`.
6. **Promote to Production** (or keep it as a private/closed track if only staff should see it) and submit for review.

## After it's live

- **Changes to the app's screens or features** go out the normal way (deploy to AWS). The store app loads them automatically; no new upload needed.
- **A new upload is needed only** when changing the app's name, icon or package details, or when Google requires apps to target a newer Android version (Google announces this about once a year; regenerate the package in PWABuilder and upload it).
- The web install (Add to Home screen) keeps working, so staff who already installed it that way don't need to switch.
