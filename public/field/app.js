// SRCA Field App (installable PWA for low-cost Android phones, e.g. Samsung Galaxy A series)
//
// Made for staff who may be new to smartphones and reading:
//  - One simple question per screen, big picture buttons, very few words.
//  - Almost no typing: tap a picture, tap + and -, tap YES or NO.
//  - Date and GPS fill in by themselves (GPS works with no signal).
//  - The word "sync" is never shown. The app says "Saved on phone" and "Sent".
//  - English and Pijin switch with one tap (Pijin text is a DRAFT for the Honiara team to check).
//
// Works with no signal:
//  - Entries are saved on the phone first (IndexedDB "outbox"), then sent when there is signal.
//  - Each entry has its own id (client_uuid), so sending twice never makes a duplicate.
//  - Every tap on an unfinished entry is saved too ("draft"), so closing the app loses nothing.
//  - Photos are shrunk on the phone before saving to keep data costs low.
//  - The project list is cached on the phone after the first login.
//
// Talks to the same API as before (routes/api.js): /api/field/login, /me, /projects,
// /my-entries, /overdue and POST /api/field/entries. The outbox format is unchanged,
// so entries saved by the previous version of the app still send.
//
// Version 3 adds:
//  - Photos send ONE AT A TIME after the report. If the signal drops, sending carries
//    on from the next photo instead of starting again (POST /api/field/entries/:uuid/photos).
//  - "Fix" for a report already sent. If the office changed the same report meanwhile,
//    the phone shows both versions side by side and the field officer picks one.
//
// Version 4 adds:
//  - Shared phones: several officers log in once each and pick a 4-number PIN.
//    "Switch person" changes who is working, with no signal needed. Every report is
//    sent with its own officer's sign-in (X-Field-Token), so it is credited to the
//    person who recorded it, whoever is holding the phone when it finally sends.
//  - Voice: a spoken note instead of typing, and a recording of each person saying
//    YES to sharing their photo (about 2 KB a second; sent after the photos, resumable).
//  - Data saver: "Send photos and voice on Wi-Fi only" (reports still go right away),
//    a count of data used this month, and the size of each report before saving.
(function () {
  'use strict';

  // ---------- small helpers ----------
  const $ = (sel) => document.querySelector(sel);
  const store = {
    get: (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } },
    set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
  };
  const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in local time
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (crypto.getRandomValues(new Uint8Array(1))[0] & 15);
      return (c === 'x' ? r : (r & 3) | 8).toString(16);
    }));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- icons ----------
  // Lucide icons (lucide.dev, ISC licence, (c) Lucide Icons and Contributors), drawn inline
  // so they work offline and take the text colour. ic('💧') or ic('droplet').
  const ICON_PATHS = {
    "droplet": "<path d=\"M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5S5 13 5 15a7 7 0 0 0 7 7\" />",
    "house": "<path d=\"M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8\" /> <path d=\"M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z\" />",
    "graduation-cap": "<path d=\"M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z\" /> <path d=\"M22 10v6\" /> <path d=\"M6 12.5V16a6 3 0 0 0 12 0v-3.5\" />",
    "hand-heart": "<path d=\"M11 14h2a2 2 0 0 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 16\" /> <path d=\"m14.45 13.39 5.05-4.694C20.196 8 21 6.85 21 5.75a2.75 2.75 0 0 0-4.797-1.837.276.276 0 0 1-.406 0A2.75 2.75 0 0 0 11 5.75c0 1.2.802 2.248 1.5 2.946L16 11.95\" /> <path d=\"m2 15 6 6\" /> <path d=\"m7 20 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a1 1 0 0 0-2.75-2.91\" />",
    "store": "<path d=\"M15 21v-5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v5\" /> <path d=\"M17.774 10.31a1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.451 0 1.12 1.12 0 0 0-1.548 0 2.5 2.5 0 0 1-3.452 0 1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.77-3.248l2.889-4.184A2 2 0 0 1 7 2h10a2 2 0 0 1 1.653.873l2.895 4.192a2.5 2.5 0 0 1-3.774 3.244\" /> <path d=\"M4 10.95V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8.05\" />",
    "users": "<path d=\"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2\" /> <path d=\"M16 3.128a4 4 0 0 1 0 7.744\" /> <path d=\"M22 21v-2a4 4 0 0 0-3-3.87\" /> <circle cx=\"9\" cy=\"7\" r=\"4\" />",
    "baby": "<path d=\"M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5\" /> <path d=\"M15 12h.01\" /> <path d=\"M19.38 6.813A9 9 0 0 1 20.8 10.2a2 2 0 0 1 0 3.6 9 9 0 0 1-17.6 0 2 2 0 0 1 0-3.6A9 9 0 0 1 12 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1\" /> <path d=\"M9 12h.01\" />",
    "hard-hat": "<path d=\"M10 10V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5\" /> <path d=\"M14 6a6 6 0 0 1 6 6v3\" /> <path d=\"M4 15v-3a6 6 0 0 1 6-6\" /> <rect x=\"2\" y=\"15\" width=\"20\" height=\"4\" rx=\"1\" />",
    "timer": "<line x1=\"10\" x2=\"14\" y1=\"2\" y2=\"2\" /> <line x1=\"12\" x2=\"15\" y1=\"14\" y2=\"11\" /> <circle cx=\"12\" cy=\"14\" r=\"8\" />",
    "banknote": "<rect width=\"20\" height=\"12\" x=\"2\" y=\"6\" rx=\"2\" /> <circle cx=\"12\" cy=\"12\" r=\"2\" /> <path d=\"M6 12h.01M18 12h.01\" />",
    "square": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\" />",
    "mic": "<path d=\"M12 19v3\" /> <path d=\"M19 10v2a7 7 0 0 1-14 0v-2\" /> <rect x=\"9\" y=\"2\" width=\"6\" height=\"13\" rx=\"3\" />",
    "smartphone": "<rect x=\"6\" y=\"2\" width=\"12\" height=\"20\" rx=\"2\" ry=\"2\" /> <path d=\"M12 18h.01\" />",
    "check": "<path d=\"M20 6 9 17l-5-5\" />",
    "x": "<path d=\"M18 6 6 18\" /> <path d=\"m6 6 12 12\" />",
    "circle-alert": "<circle cx=\"12\" cy=\"12\" r=\"10\" /> <line x1=\"12\" x2=\"12\" y1=\"8\" y2=\"12\" /> <line x1=\"12\" x2=\"12.01\" y1=\"16\" y2=\"16\" />",
    "key-round": "<path d=\"M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z\" /> <circle cx=\"16.5\" cy=\"7.5\" r=\".5\" fill=\"currentColor\" />",
    "wifi": "<path d=\"M12 20h.01\" /> <path d=\"M2 8.82a15 15 0 0 1 20 0\" /> <path d=\"M5 12.859a10 10 0 0 1 14 0\" /> <path d=\"M8.5 16.429a5 5 0 0 1 7 0\" />",
    "upload": "<path d=\"M12 3v12\" /> <path d=\"m17 8-5-5-5 5\" /> <path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\" />",
    "circle-check": "<circle cx=\"12\" cy=\"12\" r=\"10\" /> <path d=\"m16 9-5.5 5.5L8 12\" />",
    "plus": "<path d=\"M5 12h14\" /> <path d=\"M12 5v14\" />",
    "clipboard-list": "<rect width=\"8\" height=\"4\" x=\"8\" y=\"2\" rx=\"1\" ry=\"1\" /> <path d=\"M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2\" /> <path d=\"M12 11h4\" /> <path d=\"M12 16h4\" /> <path d=\"M8 11h.01\" /> <path d=\"M8 16h.01\" />",
    "users-round": "<path d=\"M18 21a8 8 0 0 0-16 0\" /> <circle cx=\"10\" cy=\"8\" r=\"5\" /> <path d=\"M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3\" />",
    "user-round": "<circle cx=\"12\" cy=\"8\" r=\"5\" /> <path d=\"M20 21a8 8 0 0 0-16 0\" />",
    "map-pin": "<path d=\"M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0\" /> <circle cx=\"12\" cy=\"10\" r=\"3\" />",
    "pencil": "<path d=\"M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z\" /> <path d=\"m15 5 4 4\" />",
    "sprout": "<path d=\"M14 9.536V7a4 4 0 0 1 4-4h1.5a.5.5 0 0 1 .5.5V5a4 4 0 0 1-4 4 4 4 0 0 0-4 4c0 2 1 3 1 5a5 5 0 0 1-1 3\" /> <path d=\"M4 9a5 5 0 0 1 8 4 5 5 0 0 1-8-4\" /> <path d=\"M5 21h14\" />",
    "camera": "<path d=\"M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z\" /> <circle cx=\"12\" cy=\"13\" r=\"3\" />",
    "trash-2": "<path d=\"M10 11v6\" /> <path d=\"M14 11v6\" /> <path d=\"M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6\" /> <path d=\"M3 6h18\" /> <path d=\"M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2\" />",
    "calendar": "<path d=\"M8 2v3\" /> <path d=\"M16 2v3\" /> <rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\" /> <path d=\"M3 9h18\" />",
    "map": "<path d=\"M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z\" /> <path d=\"M15 5.764v15\" /> <path d=\"M9 3.236v15\" />",
    "save": "<path d=\"M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z\" /> <path d=\"M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7\" /> <path d=\"M7 3v4a1 1 0 0 0 1 1h7\" />",
    "file-text": "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\" /> <path d=\"M14 2v5a1 1 0 0 0 1 1h5\" /> <path d=\"M10 9H8\" /> <path d=\"M16 13H8\" /> <path d=\"M16 17H8\" />",
    "hourglass": "<path d=\"M5 22h14\" /> <path d=\"M5 2h14\" /> <path d=\"M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22\" /> <path d=\"M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2\" />",
    "building-2": "<path d=\"M10 12h4\" /> <path d=\"M10 8h4\" /> <path d=\"M14 21v-3a2 2 0 0 0-4 0v3\" /> <path d=\"M6 10H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2\" /> <path d=\"M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16\" />",
    "lock-keyhole": "<circle cx=\"12\" cy=\"16\" r=\"1\" /> <rect x=\"3\" y=\"10\" width=\"18\" height=\"12\" rx=\"2\" /> <path d=\"M7 10V7a5 5 0 0 1 10 0v3\" />",
    "message-square-text": "<path d=\"M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z\" /> <path d=\"M7 11h10\" /> <path d=\"M7 15h6\" /> <path d=\"M7 7h8\" />",
  };
  const EMOJI_ICON = {
    "💧": "droplet",
    "🏠": "house",
    "🎓": "graduation-cap",
    "🍚": "hand-heart",
    "🏪": "store",
    "👪": "users",
    "🧒": "baby",
    "👷": "hard-hat",
    "⏱": "timer",
    "💵": "banknote",
    "⏹": "square",
    "🎤": "mic",
    "📱": "smartphone",
    "👍": "check",
    "✋": "x",
    "🤔": "circle-alert",
    "🔑": "key-round",
    "📶": "wifi",
    "📤": "upload",
    "✅": "circle-check",
    "➕": "plus",
    "📋": "clipboard-list",
    "👥": "users-round",
    "👋": "user-round",
    "📍": "map-pin",
    "✏": "pencil",
    "🚀": "sprout",
    "📷": "camera",
    "🗑": "trash-2",
    "📅": "calendar",
    "🗺": "map",
    "💾": "save",
    "📝": "file-text",
    "⏳": "hourglass",
    "🏢": "building-2",
    "🔢": "lock-keyhole",
    "💬": "message-square-text",
  };
  function ic(name, cls) {
    const key = String(name || '').replace(/\ufe0f/g, '');
    const n = EMOJI_ICON[key] || key;
    if (!ICON_PATHS[n]) return '';
    return `<svg class="ic ic--${n}${cls ? ` ${cls}` : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICON_PATHS[n]}</svg>`;
  }

  // ---------- words (English + DRAFT Pijin) ----------
  const T = {
    en: {
      app: 'Solomon Rise & Care Field App', back: 'Back', signal: 'Signal', noSignal: 'No signal',
      newEntry: 'New report', myEntries: 'My reports', logOut: 'Log out',
      ready: 'Ready to work', noneWaiting: 'No reports waiting.',
      allSent: 'All reports sent', lastSent: 'Last sent', never: 'not yet',
      savedN: '{n} saved on phone', willSend: 'They send by themselves when there is signal.',
      sendingN: 'Sending {n}…', keepOpen: 'Please keep the app open.',
      signInAgain: 'Log in again to send', signInWhy: 'Your reports are safe on this phone. Ask your supervisor to log in.',
      tipOffline: 'No signal is OK. Keep working. Reports wait on the phone.',
      overdue: '{n} water station(s) need a visit:',
      q1: 'What work did you do?', q1b: 'Which one?', q2: 'Count', q3: 'Take a photo', q4: 'Check and save',
      noProjects: 'No projects of this kind on this phone yet. Connect to signal once to download the list, or ask the office.',
      next: 'Next', noPhoto: 'No photo', save: 'Save report',
      savedTitle: 'Saved on phone', savedText: 'It sends by itself when there is signal.', another: 'New report', home: 'Home',
      takePhoto: 'Take photo', anotherPhoto: 'Take another photo', removePhoto: 'Remove photo',
      personInPhoto: 'Is there a person in the photo?', saidYes: 'Did they say YES to sharing the photo?',
      personName: "Person's name", isChild: 'Is this person a child?', parentYes: 'Did the mother or father say YES?',
      parentName: "Mother or father's name", cannotUse: 'We cannot use this photo. Remove it, or take a photo with no people.',
      answer: 'Please tap YES or NO for each question.', needName: 'Please write the name of each person in the photos.',
      yes: 'YES', no: 'NO', date: 'Date', today: 'Today', change: 'Change',
      gpsOk: 'Location saved', gpsWait: 'Finding location…', gpsNo: 'No location found. That is OK.',
      note: 'Anything to say? (you can skip this)', photos: 'Photos', none: 'none',
      onPhone: 'On phone', pending: 'Being checked', approved: 'Approved', rejected: 'Needs fixing', error: 'Needs fixing',
      removeIt: 'Remove from phone', removeAsk: 'Remove this report from the phone? It has not been sent.',
      nothingYet: 'No reports yet.',
      workers: 'How many workers this month?', hours: 'How many hours did they work?', money: 'Money earned this month (SBD)',
      graduate: 'Did a worker leave to start their own business?',
      loginTitle: 'Log in', loginHelp: 'A supervisor logs this phone in once, with signal. After that the app works with no signal.',
      email: 'Email', password: 'Password', code: '6-digit code from the authenticator app', loginBtn: 'Log in',
      needSignalLogin: 'You need signal to log in.', sentN: '{n} report(s) sent to the office',
      logoutAsk: '{n} report(s) are still on this phone. They will send after the next person logs in. Log out?',
      phoneFull: 'The phone is full. Delete some photos from the phone and try again.',
      draftLang: '',
      fix: 'Fix', fixTitle: 'Fix report', fixNote: 'Photos and voice notes stay the same.', fixSaved: 'Fix saved on phone',
      fixWaiting: 'Fix waiting to send', photosSent: '{a} of {b} photos sent',
      chooseN: '{n} report(s) waiting for you to choose', chooseWhy: 'The office changed a report you fixed.', choose: 'Choose',
      twoVersions: 'Two versions. Pick one.', twoWhy: 'The office changed this report while you were fixing it.',
      yourPhone: 'Your phone', office: 'Office', keepMine: 'Keep mine', keepOffice: 'Keep office',
      keptMine: 'Your version will be sent.', keptOffice: 'Office version kept.', noteShort: 'Note', changedBy: 'Changed by',
      switchPerson: 'Switch person', whoUses: 'Who is using the phone?', addPerson: 'Add a person to this phone', addNeedsSignal: 'Needs signal once',
      pinSet: 'Choose a 4-number PIN', pinAgain: 'Type the same PIN again', pinEnter: 'Type your PIN', pinWrong: 'Wrong PIN. Try again.',
      pinNoMatch: 'The two PINs were different. Start again.', pinWait: 'Too many tries. Wait 30 seconds.',
      pinWhy: 'So nobody else can send reports in your name on this phone.', pinFirstYou: 'First, choose your own PIN.',
      needsLogin: 'Log in again', waitingN: '{n} report(s) on phone', othersN: '{n} more report(s) from other people on this phone',
      loggedOutN: '{n} report(s) from people who logged out. They send when that person logs in again.',
      logoutAsk2: '{n} of your report(s) are still on this phone. They send after you log in here again. Log out?',
      wifiOnly: 'Send photos and voice on Wi-Fi only', wifiWhy: 'Saves phone credit. Reports still send right away.',
      heldN: '{n} photo(s) or voice note(s) wait for Wi-Fi', heldWhy: 'Reports are sent. Photos and voice go on Wi-Fi.', heldOne: 'Waits for Wi-Fi',
      dataUsed: 'Data used this month', toSend: 'About {s} to send',
      voiceNote: 'Or say it out loud', recordVoice: 'Record a voice note', recording: 'Recording… tap to stop', voiceNoteShort: 'Voice note',
      removeVoice: 'Remove', recordYes: 'Record them saying YES (best)', recordParentYes: 'Record the parent saying YES (best)', micNo: 'Allow the microphone to record.',
      addPersonTitle: 'Add a person',
      listen: 'Listen', stopListening: 'Stop reading', pinCount: '{n} of 4 numbers', homeTitle: 'Solomon Rise & Care Field App home', stepOf: 'Step {a} of 4',
    },
    pjn: {
      app: 'Solomon Rise & Care Fild App', back: 'Go bak', signal: 'Netwok', noSignal: 'No netwok',
      newEntry: 'Niu ripot', myEntries: 'Ripot blong mi', logOut: 'Lusim app',
      ready: 'Redi fo wok', noneWaiting: 'No eni ripot hem weit.',
      allSent: 'Evri ripot hem go finis', lastSent: 'Las taem hem go', never: 'no yet',
      savedN: '{n} stap long fon', willSend: 'Bae olketa go seleva taem netwok hem kam.',
      sendingN: 'Sendim {n}…', keepOpen: 'Plis lusim app hem open.',
      signInAgain: 'Saen in moa fo sendim', signInWhy: 'Ripot blong iu sef long fon ia. Askem supavaesa fo saen in.',
      tipOffline: 'No netwok hem oraet. Gohed wok. Ripot weit long fon.',
      overdue: '{n} wota stesin nidim visit:',
      q1: 'Wanem wok nao iu duim?', q1b: 'Wanem wan?', q2: 'Kaontim', q3: 'Tekem foto', q4: 'Jekem an sevem',
      noProjects: 'No eni projek olsem long fon ia yet. Konek long netwok wantaem, o askem ofis.',
      next: 'Go hed', noPhoto: 'No foto', save: 'Sevem ripot',
      savedTitle: 'Hem sev long fon', savedText: 'Bae hem go seleva taem netwok hem kam.', another: 'Niu ripot', home: 'Hom',
      takePhoto: 'Tekem foto', anotherPhoto: 'Tekem nara foto', removePhoto: 'Tekaotem foto',
      personInPhoto: 'Eniwan stap long foto?', saidYes: 'Olketa talem YES fo serem foto?',
      personName: 'Nem blong man o mere', isChild: 'Hem pikinini?', parentYes: 'Mami o dadi talem YES?',
      parentName: 'Nem blong mami o dadi', cannotUse: 'Iumi no save iusim foto ia. Tekaotem, o tekem foto wea no eni pipol.',
      answer: 'Plis tapim YES o NO fo evri kwestin.', needName: 'Plis raetem nem blong evriwan long foto.',
      yes: 'YES', no: 'NO', date: 'Det', today: 'Tude', change: 'Senisim',
      gpsOk: 'Ples hem sev', gpsWait: 'Lukaotem ples…', gpsNo: 'No faendem ples. Hem oraet.',
      note: 'Eni samting fo talem? (iu save skipim)', photos: 'Foto', none: 'nating',
      onPhone: 'Stap long fon', pending: 'Olketa lukluk', approved: 'Olketa agri', rejected: 'Mas fiksim', error: 'Mas fiksim',
      removeIt: 'Tekaotem long fon', removeAsk: 'Tekaotem ripot ia long fon? Hem no go yet.',
      nothingYet: 'No eni ripot yet.',
      workers: 'Hamas wakaman long mans ia?', hours: 'Hamas aoa olketa wok?', money: 'Mani kam insaed long mans ia (SBD)',
      graduate: 'Wanfala wakaman hem lusim fo statem bisnis blong hem?',
      loginTitle: 'Saen in', loginHelp: 'Supavaesa saen in fo fon ia wantaem, taem netwok hem stap. Afta, app hem wok nomata no netwok.',
      email: 'Imel', password: 'Paswod', code: '6-namba kod', loginBtn: 'Saen in',
      needSignalLogin: 'Iu nidim netwok fo saen in.', sentN: '{n} ripot hem go long ofis',
      logoutAsk: '{n} ripot stap long fon yet. Olketa bae go afta nara man saen in. Lusim app?',
      phoneFull: 'Fon hem ful. Tekaotem samfala foto long fon an traem moa.',
      draftLang: 'Pijin hem draft nomoa. Honiara tim mas jekem.',
      fix: 'Fiksim', fixTitle: 'Fiksim ripot', fixNote: 'Foto an voes stap semsem.', fixSaved: 'Senis hem sev long fon',
      fixWaiting: 'Senis weit fo go', photosSent: '{a} long {b} foto hem go',
      chooseN: '{n} ripot nidim iu fo jusim', chooseWhy: 'Ofis senisim wanfala ripot wea iu fiksim.', choose: 'Jusim',
      twoVersions: 'Tufala kaen. Jusim wanfala.', twoWhy: 'Ofis senisim ripot ia taem iu fiksim.',
      yourPhone: 'Fon blong iu', office: 'Ofis', keepMine: 'Kipim blong mi', keepOffice: 'Kipim blong ofis',
      keptMine: 'Bae blong iu go.', keptOffice: 'Blong ofis nao stap.', noteShort: 'Not', changedBy: 'Hu senisim',
      switchPerson: 'Senisim man', whoUses: 'Hu nao iusim fon ia?', addPerson: 'Addim nara man long fon ia', addNeedsSignal: 'Nidim netwok wantaem',
      pinSet: 'Jusim 4-namba PIN', pinAgain: 'Raetem semsem PIN moa', pinEnter: 'Raetem PIN blong iu', pinWrong: 'PIN hem rong. Traem moa.',
      pinNoMatch: 'Tufala PIN no semsem. Statem moa.', pinWait: 'Traem tumas. Weit 30 sekon.',
      pinWhy: 'Mekem no eniwan nara save sendim ripot long nem blong iu.', pinFirstYou: 'Fastaem, jusim PIN blong iu.',
      needsLogin: 'Saen in moa', waitingN: '{n} ripot long fon', othersN: '{n} moa ripot blong nara pipol long fon ia',
      loggedOutN: '{n} ripot blong pipol wea lusim app. Olketa bae go taem man ia saen in moa.',
      logoutAsk2: '{n} ripot blong iu stap long fon yet. Olketa bae go afta iu saen in moa long hia. Lusim app?',
      wifiOnly: 'Sendim foto an voes long Wi-Fi nomoa', wifiWhy: 'Sevem kredit. Ripot hem go stret.',
      heldN: '{n} foto o voes weit fo Wi-Fi', heldWhy: 'Ripot hem go finis. Foto an voes bae go long Wi-Fi.', heldOne: 'Weit fo Wi-Fi',
      dataUsed: 'Data iusim long mans ia', toSend: 'Klosap {s} fo sendim',
      voiceNote: 'O talem nomoa', recordVoice: 'Rekodim voes', recording: 'Hem rekod… tapim fo stopem', voiceNoteShort: 'Voes not',
      removeVoice: 'Tekaotem', recordYes: 'Rekodim olketa talem YES (best)', recordParentYes: 'Rekodim mami o dadi talem YES (best)', micNo: 'Letem maekrofon fo rekod.',
      addPersonTitle: 'Addim nara man',
      listen: 'Lisin', stopListening: 'Stopem rid', pinCount: '{n} long 4 namba', homeTitle: 'Solomon Rise & Care Fild App', stepOf: 'Step {a} long 4',
    },
  };
  let lang = (document.cookie.match(/(?:^|;\s*)srca_lang=(\w+)/) || [])[1] || 'en';
  if (!T[lang]) lang = 'en';
  function t(k, n) {
    const s = String(T[lang][k] != null ? T[lang][k] : T.en[k]).replace('{n}', n);
    return lang === 'en' ? s.replace(/\(s\)/g, n === 1 ? '' : 's') : s.replace(/\(s\)/g, '');
  }
  // Words with two numbers, e.g. "2 of 3 photos sent"
  function t2(k, vars) { return Object.keys(vars).reduce((s, v) => s.replace(`{${v}}`, vars[v]), t(k, vars.n)); }
  function setLang(l) {
    lang = l;
    // Cookie (IS 403) so the choice is remembered on this phone
    document.cookie = `srca_lang=${l}; path=/; max-age=31536000; SameSite=Lax`;
    render();
  }

  // ---------- kinds of work (match projects.category in the database) ----------
  // Each kind has a picture and 1-2 simple questions mapped to field_entries columns.
  const KINDS = {
    water: { pic: '💧', en: 'Water', pjn: 'Wota', type: 'visit',
      qs: [['people_served', '👪', 'How many people will use the water?', 'Hamas pipol bae iusim wota?']] },
    housing: { pic: '🏠', en: 'House repair', pjn: 'Fiksim haos', type: 'visit',
      qs: [['people_served', '👪', 'How many people live in the house?', 'Hamas pipol stap long haos?']] },
    education: { pic: '🎓', en: 'School', pjn: 'Skul', type: 'people_served',
      qs: [['people_served', '🧒', 'How many children did we help?', 'Hamas pikinini iumi helpem?']] },
    humanitarian: { pic: '🍚', en: 'Emergency help', pjn: 'Help long hadtaem', type: 'people_served',
      qs: [['people_served', '👪', 'How many people got help?', 'Hamas pipol kasem help?']] },
    business: { pic: '🏪', en: 'Business', pjn: 'Bisnis', type: 'business_metrics', biz: true },
  };
  const BIZ_QS = [['employees', '👷', 'workers', 1], ['hours_worked', '⏱️', 'hours', 10], ['monthly_revenue', '💵', 'money', 100]];
  const kindName = (k) => (KINDS[k] ? KINDS[k][lang] : k);
  const questions = (k) => (KINDS[k].biz
    ? BIZ_QS.map((q) => ({ key: q[0], pic: q[1], text: t(q[2]), step: q[3] }))
    : KINDS[k].qs.map((q) => ({ key: q[0], pic: q[1], text: lang === 'pjn' ? q[3] : q[2], step: 1 })));

  // ---------- storage on the phone (IndexedDB: outbox + draft) ----------
  // Keep drafts and unsent reports on the device so a visit can be completed
  // without signal; IndexedDB also handles the larger photo and audio payloads.
  // Version 2 adds the "kv" store for the unfinished draft. The "outbox" from version 1 is kept as is.
  let dbPromise;
  function idb() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open('srca-field', 2);
        req.onupgradeneeded = () => {
          const d = req.result;
          if (!d.objectStoreNames.contains('outbox')) d.createObjectStore('outbox', { keyPath: 'client_uuid' });
          if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return dbPromise;
  }
  async function tx(name, mode, fn) {
    const d = await idb();
    return new Promise((resolve, reject) => {
      const x = d.transaction(name, mode);
      const result = fn(x.objectStore(name));
      x.oncomplete = () => resolve(result && 'result' in result ? result.result : undefined);
      x.onerror = () => reject(x.error);
    });
  }
  const outboxAll = () => tx('outbox', 'readonly', (s) => s.getAll());
  const outboxPut = (item) => tx('outbox', 'readwrite', (s) => s.put(item));
  const outboxDelete = (id) => tx('outbox', 'readwrite', (s) => s.delete(id));
  const kvGet = (k) => tx('kv', 'readonly', (s) => s.get(k));
  const kvSet = (k, v) => tx('kv', 'readwrite', (s) => s.put(v, k));
  const kvDel = (k) => tx('kv', 'readwrite', (s) => s.delete(k));
  // Ask Android not to clear our data when the phone is low on space
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  // ---------- state ----------
  const state = { queue: [], sending: false, needLogin: false, draft: null, locked: false };

  // ---------- people on this phone (shared phones) ----------
  // srca.officers: everyone logged in on this phone: [{ id, name, role, token, pin: { salt, hash }, expired }]
  // srca.user:     the person using the phone right now
  // The PIN only stops colleagues using each other's names. It never leaves the phone.
  const officers = () => store.get('srca.officers', []);
  const saveOfficers = (list) => store.set('srca.officers', list);
  const me = () => store.get('srca.user', null);
  const officerById = (id) => officers().find((o) => o.id === id) || null;
  const tokenFor = (id) => { const o = officerById(id); return o ? o.token : null; };
  const setOfficer = (id, patch) => saveOfficers(officers().map((o) => (o.id === id ? { ...o, ...patch } : o)));
  const mineKey = () => { const u = me(); return u ? `srca.mine.${u.id}` : 'srca.mine'; };
  const draftKey = () => { const u = me(); return u ? `draft.${u.id}` : 'draft'; };
  const isMine = (item) => { const u = me(); return Boolean(u) && (!item.officer_id || item.officer_id === u.id); };
  function needsLogin() {
    const u = me();
    const o = u ? officerById(u.id) : null;
    return state.needLogin || Boolean(o && o.expired);
  }
  function markLoggedOut() {
    const u = me();
    if (u && tokenFor(u.id)) setOfficer(u.id, { expired: true }); else state.needLogin = true;
  }
  async function hashPin(pin, salt) {
    const s = salt || uuid();
    const text = `${s}:${pin}`;
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return { salt: s, hash: Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('') };
    }
    let h = 2166136261; // phones without crypto.subtle (no HTTPS): a simple hash is still better than plain text
    for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return { salt: s, hash: `f${h.toString(16)}` };
  }
  const pinMatches = async (pin, saved) => Boolean(saved) && (await hashPin(pin, saved.salt)).hash === saved.hash;

  // Lock to "Who is using the phone?" after 30 minutes away, when more than one person uses it
  const LOCK_AFTER = 30 * 60 * 1000;
  const touch = () => store.set('srca.lastActive', Date.now());
  function maybeLock() {
    if (officers().length > 1 && me() && Date.now() - store.get('srca.lastActive', Date.now()) > LOCK_AFTER) state.locked = true;
  }

  // ---------- data saver ----------
  // Field staff may pay for mobile data themselves, so media can wait for Wi-Fi
  // while the small text report is sent promptly for office review.
  const month = () => new Date().toISOString().slice(0, 7);
  function countData(bytes) {
    const d = store.get('srca.data', { month: month(), bytes: 0 });
    if (d.month !== month()) { d.month = month(); d.bytes = 0; }
    d.bytes += bytes;
    store.set('srca.data', d);
  }
  const dataThisMonth = () => { const d = store.get('srca.data', null); return d && d.month === month() ? d.bytes : 0; };
  const fmtBytes = (b) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);
  const wifiOnly = () => store.get('srca.wifiOnly', false);
  // On phone data (not Wi-Fi)? Chrome on Android says so. If the phone doesn't say, we send.
  const onPhoneData = () => Boolean(navigator.connection && navigator.connection.type === 'cellular');
  const holdMedia = () => wifiOnly() && onPhoneData();
  const mediaLeft = (i) => (i.photos || []).filter((p) => !(i.sentPhotos || []).includes(p.id)).length
    + (i.audio || []).filter((a) => !(i.sentAudio || []).includes(a.id)).length;
  const money = (v) => `SBD ${Number(v || 0).toLocaleString('en-AU')}`;

  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg; el.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => { el.hidden = true; }, 3500);
  }

  // token: undefined = the person using the phone now, null = none (log in), or a given officer's token
  async function api(path, opts = {}, token) {
    const tok = token === undefined ? tokenFor((me() || {}).id) : token;
    const headers = { 'Content-Type': 'application/json' };
    if (tok) headers['X-Field-Token'] = tok;
    const res = await fetch(path, { credentials: 'same-origin', ...opts, headers });
    const text = await res.text();
    countData((opts.body ? opts.body.length : 0) + text.length + 600); // + about 600 bytes of headers
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch (e) { /* no body */ }
    return { status: res.status, ok: res.ok, body };
  }

  // ---------- data from the server (cached for offline use) ----------
  async function refreshFromServer() {
    if (!navigator.onLine) return;
    const u = me();
    if (u && !tokenFor(u.id) && officers().length > 1) { setOfficer(u.id, { expired: true }); return; } // see trySync
    try {
      const [projects, mine, overdue] = await Promise.all([
        api('/api/field/projects'), api('/api/field/my-entries'), api('/api/field/overdue'),
      ]);
      if (projects.status === 401) { markLoggedOut(); return; }
      if (projects.ok) store.set('srca.projects', projects.body);
      if (mine.ok) store.set(mineKey(), mine.body);
      if (overdue.ok) store.set('srca.overdue', overdue.body);
    } catch (e) { /* stay with cached data */ }
  }

  // ---------- sending to the office ----------
  // The resumable outbox bridges intermittent connectivity: a failed upload
  // leaves the report and progress on the phone for the next sync attempt.
  // Outbox items (IndexedDB "outbox"):
  //  - op 'create': a new report. The report goes first, then each photo on its own.
  //    sentPhotos remembers which photos arrived, so a dropped signal resumes, never restarts.
  //  - op 'update': a fix to a report already sent (base_version = the version it started from).
  //  - no op: a report saved by app version 2, with photos inside; still sends as before.
  // status: 'waiting' | 'error' (server said something is missing) | 'conflict' (pick a version)
  const ENTRY_URL = '/api/field/entries';
  const STOP = 'stop';
  const NEXT = 'next';
  const DONE = 'done';
  const HOLD = 'hold'; // report sent; photos and voice wait for Wi-Fi
  const AUTH = 'auth'; // this officer must log in again on this phone

  async function markError(item, r) {
    item.status = 'error';
    item.error = ((r.body && r.body.errors) || ['Something is missing.']).join(' ');
    await outboxPut(item);
    return NEXT;
  }

  async function sendCreate(item, tok) {
    if (!item.created) {
      const r = await api(ENTRY_URL, { method: 'POST', body: JSON.stringify(item.payload) }, tok);
      if (r.status === 401) return AUTH;
      if (r.status === 400) return markError(item, r);
      if (!r.ok) return STOP;
      item.created = true;
      item.sentPhotos = (r.body && r.body.photos_received) || [];
      item.sentAudio = (r.body && r.body.audio_received) || [];
      await outboxPut(item);
    }
    if (!item.sentAudio) item.sentAudio = [];
    if (mediaLeft(item) && holdMedia()) return HOLD;
    for (const photo of item.photos || []) {
      if (item.sentPhotos.includes(photo.id)) continue;
      const r = await api(`${ENTRY_URL}/${item.payload.client_uuid}/photos`, {
        method: 'POST', body: JSON.stringify({ client_photo_id: photo.id, data: photo.data, person: typeof photo.person === 'boolean' ? photo.person : undefined }),
      }, tok);
      if (r.status === 401) return AUTH;
      if (r.status === 400) return markError(item, r);
      if (!r.ok) return STOP;
      item.sentPhotos.push(photo.id);
      await outboxPut(item); // remember after EVERY photo: the next try starts from the one after
      paint();
    }
    // Voice clips go last, one at a time, the same resumable way
    for (const clip of item.audio || []) {
      if (item.sentAudio.includes(clip.id)) continue;
      const r = await api(`${ENTRY_URL}/${item.payload.client_uuid}/audio`, {
        method: 'POST',
        body: JSON.stringify({ client_audio_id: clip.id, kind: clip.kind, person_name: clip.person_name || '', seconds: clip.seconds, data: clip.data }),
      }, tok);
      if (r.status === 401) return AUTH;
      if (r.status === 400) return markError(item, r);
      if (!r.ok) return STOP;
      item.sentAudio.push(clip.id);
      await outboxPut(item);
      paint();
    }
    return DONE;
  }

  async function sendUpdate(item, tok) {
    const r = await api(`${ENTRY_URL}/${item.entry_uuid}`, { method: 'PUT', body: JSON.stringify(item.payload) }, tok);
    if (r.status === 401) return AUTH;
    if (r.status === 400 || r.status === 404) return markError(item, r);
    if (r.status === 409) {
      if (!r.body || !r.body.server) return NEXT; // changed in the same instant: try again next time
      item.status = 'conflict';
      item.server = r.body.server;
      await outboxPut(item);
      return NEXT;
    }
    if (!r.ok) return STOP;
    updateCachedReport(item.entry_uuid, { ...item.payload, version: r.body.version, review_status: 'pending' });
    return DONE;
  }

  async function sendLegacy(item, tok) {
    const r = await api(ENTRY_URL, { method: 'POST', body: JSON.stringify(item.payload) }, tok);
    if (r.status === 401) return AUTH;
    if (r.status === 400) return markError(item, r);
    return r.ok ? DONE : STOP;
  }

  async function trySync() {
    if (state.sending || !navigator.onLine || !me()) return;
    // Taken BEFORE any waiting, so two "signal is back" events can't start two sends at once
    state.sending = true;
    let items;
    try {
      items = (await outboxAll()).filter((i) => i.status !== 'error' && i.status !== 'conflict').sort((a, b) => a.savedAt - b.savedAt);
    } catch (e) { state.sending = false; return; }
    if (!items.length) { state.sending = false; await refreshFromServer(); return refreshQueue(); }
    paint();
    let sent = 0;
    const blocked = new Set(); // officers who must log in again: skip their reports, keep sending others'
    try {
      for (const item of items) {
        const owner = item.officer_id || null;
        // A report only ever goes with its own officer's sign-in, never someone else's.
        // If that person logged out of this phone, it waits until they log in here again.
        if (owner && (blocked.has(owner) || !officerById(owner))) continue;
        // Logged in before shared phones (no personal sign-in) and someone else is on the phone too:
        // the browser login might be the other person's, so this officer logs in once more first
        if (owner && !tokenFor(owner) && officers().length > 1) { blocked.add(owner); setOfficer(owner, { expired: true }); continue; }
        const tok = owner ? tokenFor(owner) : undefined;
        let result;
        try {
          if (item.op === 'update') result = await sendUpdate(item, tok);
          else if (item.op === 'create') result = await sendCreate(item, tok);
          else result = await sendLegacy(item, tok);
        } catch (netErr) {
          result = STOP; // signal dropped: try again later, nothing lost
        }
        if (result === DONE) { await outboxDelete(item.client_uuid); sent += 1; }
        if (result === AUTH) {
          if (owner && tokenFor(owner)) { blocked.add(owner); setOfficer(owner, { expired: true }); } else { state.needLogin = true; break; }
        }
        if (result === STOP) break;
      }
      if (sent) {
        if (!blocked.size) state.needLogin = false;
        store.set('srca.lastSync', Date.now());
        toast(t('sentN', sent));
      }
      await refreshFromServer();
    } finally {
      state.sending = false;
      await refreshQueue();
    }
  }

  // Keep the cached copy of "my reports" in step after a fix is sent or a version is chosen
  function updateCachedReport(uuid, values) {
    const mine = store.get(mineKey(), []);
    const m = mine.find((x) => x.client_uuid === uuid);
    if (!m) return;
    ['entry_date', 'people_served', 'employees', 'hours_worked', 'monthly_revenue', 'graduate_started_business', 'note', 'version', 'review_status']
      .forEach((k) => { if (values[k] !== undefined) m[k] = values[k]; });
    store.set(mineKey(), mine);
  }

  async function refreshQueue() {
    state.queue = await outboxAll();
    paint();
    if (['home', 'list'].includes(route())) render();
  }

  // ---------- photo: made small ON THE PHONE (about 150 KB) ----------
  function compress(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        let q = 0.6;
        let data = c.toDataURL('image/jpeg', q);
        while (data.length * 0.75 > 200 * 1024 && q > 0.3) { q -= 0.1; data = c.toDataURL('image/jpeg', q); }
        resolve({ data, kb: Math.round((data.length * 0.75) / 1024) });
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read that photo.')); };
      img.src = url;
    });
  }

  // ---------- voice: recorded ON THE PHONE, small (about 2 KB a second) ----------
  const canRecord = () => Boolean(window.MediaRecorder && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  const clock = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  let rec = null; // the recording in progress
  async function startRecording(maxSec, onDone) {
    stopRecording(true);
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    } catch (e) { toast(t('micNo')); return false; }
    const type = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm']
      .find((m) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || '';
    // 16 kbit/s mono Opus: clear speech, about 2 KB a second
    const mr = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 16000 } : { audioBitsPerSecond: 16000 });
    const chunks = [];
    const started = Date.now();
    const r = { mr, cancelled: false, timer: null };
    rec = r;
    mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    mr.onstop = () => {
      stream.getTracks().forEach((tr) => tr.stop());
      clearInterval(r.timer);
      if (rec === r) rec = null;
      if (r.cancelled || !chunks.length) return;
      const blob = new Blob(chunks, { type: mr.mimeType || type || 'audio/webm' });
      const fr = new FileReader();
      fr.onload = () => onDone({ id: uuid(), data: fr.result, seconds: Math.max(1, Math.round((Date.now() - started) / 1000)), kb: Math.round(blob.size / 1024) });
      fr.readAsDataURL(blob);
    };
    mr.start(1000);
    r.timer = setInterval(() => {
      const sec = Math.round((Date.now() - started) / 1000);
      const el = $('#rec-time');
      if (el) el.textContent = clock(sec);
      if (sec >= maxSec) stopRecording();
    }, 500);
    return true;
  }
  function stopRecording(cancel) {
    if (!rec) return;
    rec.cancelled = Boolean(cancel);
    if (cancel) state.recKey = null;
    try { rec.mr.stop(); } catch (e) { rec = null; }
  }
  // One record / stop / play-and-remove control. key: 'note' or 'c<photo number>'
  function recorderHtml(key, clip, label) {
    if (rec && state.recKey === key) {
      return `<button type="button" class="recbtn recbtn--on" data-rec-stop="${key}"><span class="pic" aria-hidden="true">${ic('⏹')}</span><span>${esc(t('recording'))} <strong id="rec-time">0:00</strong></span></button>`;
    }
    if (clip) {
      return `<div class="clip"><audio controls preload="metadata" src="${clip.data}"></audio><span class="small muted">${clock(clip.seconds)}</span><button type="button" class="link" data-rec-del="${key}">${ic('🗑')} ${esc(t('removeVoice'))}</button></div>`;
    }
    return canRecord() ? `<button type="button" class="recbtn" data-rec="${key}"><span class="pic" aria-hidden="true">${ic('🎤')}</span><span>${esc(label)}</span></button>` : '';
  }
  function bindRecorder(setClip) {
    view.querySelectorAll('[data-rec]').forEach((b) => b.addEventListener('click', async () => {
      const key = b.dataset.rec;
      state.recKey = key;
      const ok = await startRecording(key === 'note' ? 120 : 30, (clip) => { setClip(key, clip); state.recKey = null; keep(); render(); });
      if (!ok) state.recKey = null;
      render();
    }));
    view.querySelectorAll('[data-rec-stop]').forEach((b) => b.addEventListener('click', () => stopRecording()));
    view.querySelectorAll('[data-rec-del]').forEach((b) => b.addEventListener('click', () => { setClip(b.dataset.recDel, null); keep(); render(); }));
  }

  // ---------- the unfinished report (saved on every tap) ----------
  const newDraft = () => ({ client_uuid: uuid(), kind: '', project_id: null, project_name: '', metrics: {}, graduate: null,
    date: today(), gps: null, gpsState: 'wait', note: '', photos: [], voice: null });
  const keep = () => { if (state.draft) kvSet(draftKey(), state.draft).catch(() => {}); };
  const dropDraft = () => { state.draft = null; kvDel(draftKey()).catch(() => {}); };
  function getLocation(d) {
    if (!navigator.geolocation) { d.gpsState = 'no'; return; }
    d.gpsState = 'wait';
    // Low accuracy saves battery; we only need village level (the server rounds it to ~1 km)
    navigator.geolocation.getCurrentPosition(
      (pos) => { d.gps = { lat: pos.coords.latitude, lng: pos.coords.longitude }; d.gpsState = 'ok'; keep(); if (route() === 'check') render(); },
      () => { d.gpsState = 'no'; keep(); if (route() === 'check') render(); },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 10 * 60 * 1000 }
    );
  }

  // ---------- screens ----------
  const view = $('#view');
  const route = () => location.hash.replace('#', '') || 'home';
  function go(r) { if (route() === r) render(); else location.hash = r; }
  window.addEventListener('hashchange', () => { stopRecording(true); stopListening(); view.onkeydown = null; render(); view.focus(); window.scrollTo(0, 0); });

  // ---------- Listen: read the screen aloud with the phone's own voice (works with no signal) ----------
  const listenBtn = $('#listen');
  function setListening(on) {
    listenBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    listenBtn.setAttribute('aria-label', on ? t('stopListening') : t('listen'));
    listenBtn.title = listenBtn.getAttribute('aria-label');
  }
  function stopListening() { if (window.ReadAloud && window.ReadAloud.speaking()) window.ReadAloud.stop(); }
  if (window.ReadAloud && window.ReadAloud.supported) {
    listenBtn.hidden = false;
    listenBtn.addEventListener('click', () => {
      if (listenBtn.getAttribute('aria-pressed') === 'true') return window.ReadAloud.stop();
      setListening(true);
      window.ReadAloud.start(view, { onDone: () => setListening(false) });
    });
  }
  $('#back').addEventListener('click', () => {
    const editing = state.draft && state.draft.mode === 'edit';
    const prev = { work: 'home', project: 'work', count: editing ? 'list' : 'project', photo: 'count', check: editing ? 'count' : 'photo', list: 'home', login: officers().length > 1 || !me() ? 'people' : 'home', conflict: 'list', people: 'home', pin: 'people', pinset: 'home' }[route()] || 'home';
    if (route() === 'login') state.adding = false;
    if (editing && route() === 'count') { dropDraft(); return go('list'); }
    go(prev === 'project' && state.draft && projectsFor(state.draft.kind).length < 2 ? 'work' : prev);
  });

  function paint() {
    const n = state.queue.length;
    const net = $('#net');
    net.textContent = (navigator.onLine ? t('signal') : t('noSignal')) + (n ? ` · ${n}` : '');
    net.className = `pill ${navigator.onLine ? 'pill--on' : 'pill--off'}`;
  }

  // Which control has focus, as a selector that still finds it after the screen is redrawn
  function focusKey() {
    const a = document.activeElement;
    if (!a || a === view || !view.contains(a)) return null;
    const inShot = a.closest('[data-i]');
    const pre = inShot && inShot !== a ? `[data-i="${inShot.getAttribute('data-i')}"] ` : '';
    if (a.id) return { sel: `#${CSS.escape(a.id)}`, el: a };
    const attrs = [...a.attributes].filter((x) => x.name.startsWith('data-'));
    if (!attrs.length) return null;
    return { sel: pre + a.tagName.toLowerCase() + attrs.map((x) => `[${x.name}="${CSS.escape(x.value)}"]`).join(''), el: a };
  }
  function restoreFocus(k) {
    if (!k) return;
    let el = view.querySelector(k.sel);
    // Record button became Stop (or the other way round): keep focus on the same spot
    if (!el && k.el.dataset.rec) el = view.querySelector(`[data-rec-stop="${CSS.escape(k.el.dataset.rec)}"]`);
    if (!el && k.el.dataset.recStop) el = view.querySelector(`[data-rec-del="${CSS.escape(k.el.dataset.recStop)}"], [data-rec="${CSS.escape(k.el.dataset.recStop)}"]`);
    if (el) el.focus({ preventScroll: true });
  }

  function render() {
    const k = focusKey();
    renderScreen();
    restoreFocus(k);
  }

  function renderScreen() {
    const r = route();
    document.documentElement.lang = lang === 'pjn' ? 'pis' : 'en';
    if (listenBtn && listenBtn.getAttribute('aria-pressed') !== 'true') setListening(false);
    // No way back from: a required PIN, the first log in, or the locked "who is using the phone" screen
    const noBack = ['home', 'done'].concat(me() || officers().length ? [] : ['login'], state.locked || !me() ? ['people'] : [], state.afterPin ? [] : ['pinset']);
    $('#back').hidden = noBack.includes(r);
    $('#back-text').textContent = t('back');
    $('#title').textContent = ['home', 'done', 'login', 'people'].includes(r) ? t('app') : 'Solomon Rise & Care';
    paint();
    // Nobody using the phone: log in, or (if others are still on it) pick who you are
    if (!me() && r !== 'login' && !(officers().length && ['people', 'pin'].includes(r))) return officers().length ? screens.people() : screens.login();
    // Shared phone left alone for a while: ask who is using it
    if (state.locked && !['people', 'pin', 'login'].includes(r)) return screens.people();
    (screens[r] || screens.home)();
  }

  const dots = (n) => `<div class="dots" role="img" aria-label="${esc(t2('stepOf', { a: n }))}">${[1, 2, 3, 4].map((i) => `<span class="${i <= n ? 'on' : ''}"></span>`).join('')}</div>`;
  const yn = (key, val) => `<div class="yn"><button type="button" class="yes" data-yn="${key}" data-v="1" aria-pressed="${val === true}"><span class="pic">${ic('👍')}</span>${esc(t('yes'))}</button>`
    + `<button type="button" class="no" data-yn="${key}" data-v="0" aria-pressed="${val === false}"><span class="pic">${ic('✋')}</span>${esc(t('no'))}</button></div>`;
  const projectsFor = (kind) => store.get('srca.projects', []).filter((p) => (kind === 'business' ? p.type === 'business' : p.type !== 'business' && p.category === kind));

  function statusCard() {
    const waitingItems = state.queue.filter((i) => i.status !== 'error' && i.status !== 'conflict');
    const waiting = waitingItems.length;
    const conflicts = state.queue.filter((i) => i.status === 'conflict' && isMine(i)).length;
    // Reports already sent, only photos/voice left, and the phone is on data with "Wi-Fi only" on
    const held = holdMedia() ? waitingItems.filter((i) => i.op === 'create' && i.created && mediaLeft(i)) : [];
    if (conflicts) {
      return `<div class="status status--bad"><span class="ico">${ic('🤔')}</span><div><strong>${esc(t('chooseN', conflicts))}</strong>${esc(t('chooseWhy'))}<br><button class="link" type="button" data-go="conflict">${esc(t('choose'))}</button></div></div>`;
    }
    if (needsLogin() && waitingItems.some(isMine)) {
      return `<div class="status status--bad"><span class="ico">${ic('🔑')}</span><div><strong>${esc(t('signInAgain'))}</strong>${esc(t('signInWhy'))}<br><button class="link" type="button" data-go="login">${esc(t('loginBtn'))}</button></div></div>`;
    }
    if (held.length && held.length === waiting && !state.sending) {
      const files = held.reduce((n, i) => n + mediaLeft(i), 0);
      return `<div class="status status--wait"><span class="ico">${ic('📶')}</span><div><strong>${esc(t('heldN', files))}</strong>${esc(t('heldWhy'))}</div></div>`;
    }
    if (waiting && state.sending) return `<div class="status status--send"><span class="ico">${ic('📤')}</span><div><strong>${esc(t('sendingN', waiting))}</strong>${esc(t('keepOpen'))}</div></div>`;
    if (waiting) return `<div class="status status--wait"><span class="ico">${ic('📱')}</span><div><strong>${esc(t('savedN', waiting))}</strong>${esc(t('willSend'))}</div></div>`;
    const last = store.get('srca.lastSync', null);
    if (!last) return `<div class="status status--ok"><span class="ico">${ic('👍')}</span><div><strong>${esc(t('ready'))}</strong>${esc(t('noneWaiting'))}</div></div>`;
    return `<div class="status status--ok"><span class="ico">${ic('✅')}</span><div><strong>${esc(t('allSent'))}</strong>${esc(t('lastSent'))}: ${esc(new Date(last).toLocaleString())}</div></div>`;
  }

  const screens = {
    // ----- Log in (once, with signal) -----
    login() {
      view.innerHTML = `${state.adding ? '' : '<div class="brandmark"><img src="/field/logo.svg" alt="Solomon Rise &amp; Care Association" width="280" height="80"></div>'}<h1>${state.adding ? `${ic('👥')} ${esc(t('addPersonTitle'))}` : esc(t('loginTitle'))}</h1><p class="muted">${esc(t('loginHelp'))}</p>
        <form id="login-form" novalidate>
          <div class="field"><label for="email">${esc(t('email'))}</label><input class="text" id="email" name="email" type="email" autocomplete="username" required></div>
          <div class="field"><label for="password">${esc(t('password'))}</label><input class="text" id="password" name="password" type="password" autocomplete="current-password" required></div>
          <div class="field" id="code-wrap" hidden><label for="code">${esc(t('code'))}</label><input class="text" id="code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7"></div>
          <p id="login-error" class="alert" role="alert" hidden></p>
          <button class="big big--go" type="submit">${esc(t('loginBtn'))}</button>
        </form>
        <div class="lang" role="group" aria-label="Language"><button type="button" data-l="en" aria-pressed="${lang === 'en'}">English</button><button type="button" data-l="pjn" aria-pressed="${lang === 'pjn'}">Pijin</button></div>`;
      bindLang();
      $('#login-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const err = $('#login-error');
        err.hidden = true;
        if (!navigator.onLine) { err.textContent = t('needSignalLogin'); err.hidden = false; return; }
        const f = e.target;
        try {
          const r = await api('/api/field/login', { method: 'POST', body: JSON.stringify({ email: f.email.value, password: f.password.value, code: f.code.value }) }, null);
          if (r.body && r.body.mfaRequired) $('#code-wrap').hidden = false;
          if (!r.ok) throw new Error((r.body && r.body.error) || 'Could not log in.');
          const u = r.body.user;
          const before = officerById(u.id);
          // Logged in again on this phone: retire the old sign-in so the office sees one per phone
          if (before && before.token && r.body.token) api('/api/field/logout', { method: 'POST' }, before.token).catch(() => {});
          // Remember this person on the phone, with their own sign-in (token) for sending
          saveOfficers(officers().filter((o) => o.id !== u.id).concat([{
            id: u.id, name: u.name, role: u.role, mfa: u.mfa, token: r.body.token || null, pin: before ? before.pin : null, expired: false,
          }]));
          store.set('srca.user', u);
          touch();
          state.needLogin = false; state.adding = false; state.locked = false;
          try { state.draft = (await kvGet(draftKey())) || null; } catch (ex2) { state.draft = null; }
          await refreshFromServer();
          // More than one person on this phone: everyone needs a PIN to switch
          if (officers().length > 1 && !officerById(u.id).pin) { state.pinSetFor = u.id; go('pinset'); } else go('home');
          trySync();
        } catch (ex) { err.textContent = ex.message; err.hidden = false; }
      });
    },

    // ----- Home -----
    home() {
      const user = me();
      const mine = store.get(mineKey(), []);
      const fixN = mine.filter((m) => m.review_status === 'rejected').length + state.queue.filter((i) => i.status === 'error' && isMine(i)).length;
      const shared = officers().length > 1;
      const overdue = store.get('srca.overdue', []);
      const resume = state.draft && state.draft.mode !== 'edit' && state.draft.kind && state.draft.project_id;
      view.innerHTML = `<h1 class="visually-hidden">${esc(t('homeTitle'))}</h1>${user ? `<p class="muted" style="margin:4px 0 12px">${ic('👋')} ${esc(user.name.split(' ')[0])}</p>` : ''}
        ${statusCard()}
        ${resume ? `<button class="big big--outline" type="button" id="resume"><span class="ico">${ic(KINDS[state.draft.kind].pic)}</span>${esc(state.draft.project_name)} …</button>` : ''}
        <button class="big" type="button" id="new"><span class="ico">${ic('➕')}</span>${esc(t('newEntry'))}</button>
        <button class="big big--outline" type="button" data-go="list"><span class="ico">${ic('📋')}</span>${esc(t('myEntries'))}${fixN ? `<span class="badge">${fixN}</span>` : ''}</button>
        ${shared ? `<button class="big big--outline" type="button" data-go="people"><span class="ico">${ic('👥')}</span>${esc(t('switchPerson'))}</button>` : ''}
        ${overdue.length ? `<div class="tip">${ic('💧')} ${esc(t('overdue', overdue.length))} ${esc(overdue.slice(0, 3).map((o) => o.name).join(', '))}${overdue.length > 3 ? '…' : ''}</div>` : ''}
        ${!navigator.onLine ? `<div class="tip">${esc(t('tipOffline'))}</div>` : ''}
        <div class="lang" role="group" aria-label="Language"><button type="button" data-l="en" aria-pressed="${lang === 'en'}">English</button><button type="button" data-l="pjn" aria-pressed="${lang === 'pjn'}">Pijin</button></div>
        ${lang === 'pjn' ? `<p class="small muted center" style="margin-top:8px">${esc(t('draftLang'))}</p>` : ''}
        <div class="setting">
          <label class="switch"><input type="checkbox" id="wifi-only" ${wifiOnly() ? 'checked' : ''}><span>${ic('📶')} ${esc(t('wifiOnly'))}</span></label>
          <p class="small muted">${esc(t('wifiWhy'))}<br>${esc(t('dataUsed'))}: <strong id="data-used">${esc(fmtBytes(dataThisMonth()))}</strong></p>
        </div>
        <p class="center">${shared ? '' : `<button id="add-person" class="link" type="button">${ic('👥')} ${esc(t('addPerson'))}</button> · `}<button id="logout" class="link" type="button">${esc(t('logOut'))}</button></p>`;
      $('#new').addEventListener('click', () => { state.draft = newDraft(); keep(); go('work'); });
      if (resume) $('#resume').addEventListener('click', () => go('count'));
      $('#logout').addEventListener('click', logout);
      if ($('#add-person')) $('#add-person').addEventListener('click', addPerson);
      $('#wifi-only').addEventListener('change', (e) => { store.set('srca.wifiOnly', e.target.checked); paint(); trySync(); render(); });
      bindLang();
    },

    // ----- Step 1: tap a picture -----
    work() {
      if (!state.draft) { state.draft = newDraft(); keep(); }
      const d = state.draft;
      const kinds = Object.keys(KINDS).filter((k) => projectsFor(k).length || !store.get('srca.projects', []).length);
      view.innerHTML = `${dots(1)}<h1>${esc(t('q1'))}</h1><div class="tiles">${kinds.map((k) => `<button type="button" class="tile" data-k="${k}" aria-pressed="${d.kind === k}"><span class="pic" aria-hidden="true">${ic(KINDS[k].pic)}</span>${esc(kindName(k))}</button>`).join('')}</div>`;
      view.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => {
        if (d.kind !== b.dataset.k) { d.metrics = {}; d.graduate = null; d.project_id = null; d.project_name = ''; }
        d.kind = b.dataset.k;
        if (d.gpsState !== 'ok') getLocation(d);
        const list = projectsFor(d.kind);
        if (list.length === 1) { d.project_id = list[0].id; d.project_name = list[0].name; keep(); go('count'); return; }
        keep(); go('project');
      }));
    },

    // ----- Step 1b: which project (skipped when there is only one) -----
    project() {
      const d = state.draft;
      if (!d || !d.kind) return go('work');
      const list = projectsFor(d.kind);
      view.innerHTML = `${dots(1)}<h1>${ic(KINDS[d.kind].pic)} ${esc(t('q1b'))}</h1>${list.length
        ? list.map((p) => `<button type="button" class="choice" data-p="${p.id}"><span class="pic" aria-hidden="true">${ic('📍')}</span><span>${esc(p.name)}<small>${esc([p.village, p.province].filter(Boolean).join(', '))}</small></span></button>`).join('')
        : `<p class="alert">${esc(t('noProjects'))}</p>`}`;
      view.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => {
        const p = list.find((x) => String(x.id) === b.dataset.p);
        d.project_id = p.id; d.project_name = p.name; keep(); go('count');
      }));
    },

    // ----- Step 2: count with big - and + -----
    count() {
      const d = state.draft;
      if (!d || !d.project_id) return go('work');
      const qs = questions(d.kind);
      view.innerHTML = `${d.mode === 'edit' ? `<p class="small muted" style="margin:0 0 6px">${ic('✏')} ${esc(t('fixTitle'))}</p>` : dots(2)}<h1>${ic(KINDS[d.kind].pic)} ${esc(d.project_name)}</h1>
        ${qs.map((q) => `<div class="q"><label for="m-${q.key}"><span class="pic" aria-hidden="true">${ic(q.pic)}</span>${esc(q.text)}</label><div class="stepper">
          <button type="button" data-k="${q.key}" data-d="-${q.step}" aria-label="Less">−</button>
          <input id="m-${q.key}" data-k="${q.key}" inputmode="numeric" pattern="[0-9]*" value="${d.metrics[q.key] == null ? 0 : d.metrics[q.key]}">
          <button type="button" data-k="${q.key}" data-d="${q.step}" aria-label="More">+</button></div></div>`).join('')}
        ${KINDS[d.kind].biz ? `<div class="q"><span class="q__label"><span class="pic" aria-hidden="true">${ic('🚀')}</span>${esc(t('graduate'))}</span>${yn('graduate', d.graduate)}</div>` : ''}
        <button class="big big--go" type="button" id="next">${esc(t('next'))} →</button>`;
      view.querySelectorAll('button[data-d]').forEach((b) => b.addEventListener('click', () => {
        const input = $(`#m-${b.dataset.k}`);
        input.value = Math.max(0, (parseInt(input.value, 10) || 0) + Number(b.dataset.d));
        d.metrics[b.dataset.k] = Number(input.value); keep();
      }));
      view.querySelectorAll('input[data-k]').forEach((input) => {
        input.addEventListener('focus', () => input.select());
        input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, ''); d.metrics[input.dataset.k] = Number(input.value || 0); keep(); });
      });
      bindYesNo((key, v) => { d[key] = v; });
      $('#next').addEventListener('click', () => go(d.mode === 'edit' ? 'check' : 'photo'));
    },

    // ----- Step 3: photo, with consent as YES / NO -----
    // Ask about people and permission at capture time, while the officer can
    // check with them, so photos without valid consent stay out of public use.
    photo() {
      const d = state.draft;
      if (!d || !d.project_id) return go('work');
      let html = `${dots(3)}<h1>${ic('📷')} ${esc(t('q3'))}</h1>`;
      d.photos.forEach((p, i) => {
        html += `<div class="shot" data-i="${i}"><img src="${p.data}" alt="Photo ${i + 1}"><div class="shot__body">
          <div class="q"><span class="q__label">${esc(t('personInPhoto'))}</span>${yn('person', p.person)}</div>`;
        if (p.person) {
          html += `<div class="q"><span class="q__label">${esc(t('saidYes'))}</span>${yn('saidYes', p.saidYes)}</div>`;
          if (p.saidYes === false) html += `<p class="alert">${esc(t('cannotUse'))}</p>`;
          if (p.saidYes) {
            html += `<div class="q"><label for="pn${i}">${esc(t('personName'))}</label><input class="text" id="pn${i}" data-f="name" value="${esc(p.name)}" autocomplete="off"></div>
              <div class="q"><span class="q__label">${esc(t('isChild'))}</span>${yn('child', p.child)}</div>`;
            if (p.child) {
              html += `<div class="q"><span class="q__label">${esc(t('parentYes'))}</span>${yn('parentYes', p.parentYes)}</div>`;
              if (p.parentYes === false) html += `<p class="alert">${esc(t('cannotUse'))}</p>`;
              if (p.parentYes) html += `<div class="q"><label for="pp${i}">${esc(t('parentName'))}</label><input class="text" id="pp${i}" data-f="parentName" value="${esc(p.parentName)}" autocomplete="off"></div>`;
            }
            // Spoken consent: a short recording of the person (or parent) saying YES
            if (p.child === false || (p.child && p.parentYes)) {
              html += `<div class="q">${recorderHtml(`c${i}`, p.consentAudio, p.child ? t('recordParentYes') : t('recordYes'))}</div>`;
            }
          }
        }
        html += `<button type="button" class="remove" data-rm="${i}">${ic('🗑')} ${esc(t('removePhoto'))}</button></div></div>`;
      });
      if (d.photos.length < 3) {
        html += `<label class="camera"><span class="pic" aria-hidden="true">${ic('📷')}</span>${esc(d.photos.length ? t('anotherPhoto') : t('takePhoto'))}<input id="photo-input" type="file" accept="image/*" capture="environment"></label>`;
      }
      html += `<p id="err" class="alert" role="alert" hidden></p><button class="big big--go" type="button" id="next">${esc(d.photos.length ? t('next') : t('noPhoto'))} →</button>`;
      view.innerHTML = html;

      const input = $('#photo-input');
      if (input) {
        input.addEventListener('change', async () => {
          if (!input.files[0]) return;
          try {
            const p = await compress(input.files[0]);
            d.photos.push({ data: p.data, kb: p.kb, person: null, saidYes: null, name: '', child: null, parentYes: null, parentName: '' });
            keep(); render();
          } catch (ex) { toast(ex.message); }
        });
      }
      bindYesNo((key, v, el) => { d.photos[Number(el.closest('[data-i]').dataset.i)][key] = v; });
      view.querySelectorAll('[data-f]').forEach((el) => el.addEventListener('input', () => { d.photos[Number(el.closest('[data-i]').dataset.i)][el.dataset.f] = el.value; keep(); }));
      view.querySelectorAll('[data-rm]').forEach((b) => b.addEventListener('click', () => { stopRecording(true); d.photos.splice(Number(b.dataset.rm), 1); keep(); render(); }));
      bindRecorder((key, clip) => { const p = d.photos[Number(key.slice(1))]; if (p) p.consentAudio = clip; });
      $('#next').addEventListener('click', () => {
        stopRecording(true);
        const problem = photoProblem(d.photos);
        if (problem) { const e = $('#err'); e.textContent = problem; e.hidden = false; e.scrollIntoView({ block: 'center' }); return; }
        go('check');
      });
    },

    // ----- Step 4: check and save -----
    check() {
      const d = state.draft;
      if (!d || !d.project_id) return go('work');
      const nums = questions(d.kind).map((q) => `<div class="row"><span class="pic">${ic(q.pic)}</span><span>${esc(q.text)} <strong>${esc(q.key === 'monthly_revenue' ? money(d.metrics[q.key]) : d.metrics[q.key] || 0)}</strong></span></div>`).join('');
      // What this report will cost to send (photos and voice are most of it)
      const clips = [d.voice].concat(d.photos.map((p) => p.consentAudio)).filter(Boolean);
      const bytes = 3000 + d.photos.reduce((n, p) => n + p.data.length, 0) + clips.reduce((n, c) => n + c.data.length, 0);
      const gps = { ok: esc(t('gpsOk')), wait: esc(t('gpsWait')), no: esc(t('gpsNo')) }[d.gpsState] || '';
      const editing = d.mode === 'edit';
      view.innerHTML = `${editing ? '' : dots(4)}<h1>${editing ? `${ic('✏')} ${esc(t('fixTitle'))}` : `${ic('✅')} ${esc(t('q4'))}`}</h1>
        <div class="summary">
          <div class="row"><span class="pic">${ic(KINDS[d.kind].pic)}</span><strong>${esc(d.project_name)}</strong></div>
          ${nums}
          ${KINDS[d.kind].biz && d.graduate != null ? `<div class="row"><span class="pic">${ic('🚀')}</span><span>${esc(t('graduate'))} <strong>${esc(d.graduate ? t('yes') : t('no'))}</strong></span></div>` : ''}
          ${editing ? `<div class="row"><span class="pic">${ic('📷')}</span><span>${esc(t('fixNote'))}</span></div>` : `<div class="row"><span class="pic">${ic('📷')}</span><span>${esc(t('photos'))}: <strong>${d.photos.length || esc(t('none'))}</strong></span></div>`}
          <div class="row"><span class="pic">${ic('📅')}</span><span>${esc(d.date === today() ? t('today') : d.date)}</span><button class="link" type="button" id="ch-date">${esc(t('change'))}</button></div>
          ${editing ? '' : `<div class="row"><span class="pic">${ic('🗺')}</span><span>${gps}</span></div>`}
          ${!editing && d.voice ? `<div class="row"><span class="pic">${ic('🎤')}</span><span>${esc(t('voiceNoteShort'))} <strong>${clock(d.voice.seconds)}</strong></span></div>` : ''}
          ${editing ? '' : `<div class="row"><span class="pic">${ic('📶')}</span><span>${esc(t2('toSend', { s: fmtBytes(bytes) }))}${holdMedia() && (d.photos.length || clips.length) ? ` · ${esc(t('heldOne'))}` : ''}</span></div>`}
        </div>
        <div class="q" id="date-box" hidden><label for="date">${esc(t('date'))}</label><input class="text" type="date" id="date" value="${esc(d.date)}" max="${today()}"></div>
        <div class="q"><label for="note">${esc(t('note'))}</label><textarea class="text" id="note" maxlength="2000">${esc(d.note)}</textarea></div>
        ${editing ? '' : `<div class="q"><span class="q__label">${ic('🎤')} ${esc(t('voiceNote'))}</span>${recorderHtml('note', d.voice, t('recordVoice'))}</div>`}
        <button class="big big--go" type="button" id="save">${ic('💾')} ${esc(t('save'))}</button>`;
      $('#ch-date').addEventListener('click', () => { $('#date-box').hidden = false; $('#date').focus(); });
      $('#date').addEventListener('change', (e) => { d.date = e.target.value || today(); keep(); });
      $('#note').addEventListener('input', (e) => { d.note = e.target.value; keep(); });
      $('#save').addEventListener('click', () => { stopRecording(true); (editing ? saveEdit : saveDraft)(); });
      bindRecorder((key, clip) => { d.voice = clip; });
    },

    // ----- Saved -----
    done() {
      const fixed = state.lastSave === 'edit';
      view.innerHTML = `<div class="done"><div class="pic">${ic('✅')}</div><h1>${esc(fixed ? t('fixSaved') : t('savedTitle'))}</h1><p>${esc(t('savedText'))}</p></div>
        <button class="big" type="button" id="again"><span class="ico">${ic('➕')}</span>${esc(t('another'))}</button>
        <button class="big big--outline" type="button" data-go="home"><span class="ico">${ic('🏠')}</span>${esc(t('home'))}</button>`;
      $('#again').addEventListener('click', () => { state.draft = newDraft(); keep(); go('work'); });
    },

    // ----- My reports -----
    list() {
      const pic = (k) => (KINDS[k] ? KINDS[k].pic : '📝');
      const fixing = new Set(state.queue.filter((i) => i.op === 'update').map((i) => i.entry_uuid));
      const others = state.queue.filter((i) => !isMine(i));
      const gone = others.filter((i) => !officerById(i.officer_id)).length;
      const phoneRows = state.queue.filter(isMine).map((i) => {
        let chip = `<span class="chip chip--phone">${ic('📱')} ${esc(t('onPhone'))}</span>`;
        let extra = '';
        if (i.status === 'error') {
          chip = `<span class="chip chip--error">${ic('✏')} ${esc(t('error'))}</span>`;
          extra = `<div class="note">${ic('💬')} ${esc(i.error)}</div><button type="button" class="link" data-del="${esc(i.client_uuid)}">${ic('🗑')} ${esc(t('removeIt'))}</button>`;
        } else if (i.status === 'conflict') {
          chip = `<span class="chip chip--error">${ic('🤔')} ${esc(t('choose'))}</span>`;
          extra = `<button type="button" class="link" data-go="conflict">${esc(t('twoVersions'))}</button>`;
        } else if (i.op === 'update') {
          chip = `<span class="chip chip--phone">${ic('✏')} ${esc(t('fixWaiting'))}</span>`;
        } else if (i.op === 'create' && i.created && ((i.photos || []).length || (i.audio || []).length)) {
          extra = `<div class="small muted" style="flex-basis:100%">${(i.photos || []).length ? `${ic('📷')} ${esc(t2('photosSent', { a: i.sentPhotos.length, b: i.photos.length }))}` : ''}${(i.audio || []).length ? ` ${ic('🎤')} ${(i.sentAudio || []).length}/${i.audio.length}` : ''}${holdMedia() && mediaLeft(i) ? ` · ${ic('📶')} ${esc(t('heldOne'))}` : ''}</div>`;
        }
        const date = i.payload.entry_date || '';
        return `<div class="report"><span class="pic">${ic(pic(i.kind))}</span><div class="what"><strong>${esc(i.project_name || i.label)}</strong><span class="small muted">${esc(date)}</span></div>${chip}${extra}</div>`;
      });
      const serverRows = store.get(mineKey(), []).map((m) => {
        const canFix = m.review_status !== 'approved' && !fixing.has(m.client_uuid) && m.version != null;
        return `<div class="report"><span class="pic">${ic(pic(kindOfReport(m)))}</span><div class="what"><strong>${esc(m.project)}</strong><span class="small muted">${esc(String(m.entry_date).slice(0, 10))}</span></div>
          <span class="chip chip--${esc(m.review_status)}">${ic({ approved: '✅', pending: '⏳', rejected: '✏️' }[m.review_status] || '')} ${esc(t(m.review_status))}</span>
          ${m.review_status === 'rejected' && m.review_comment ? `<div class="note">${ic('💬')} ${esc(m.review_comment)}</div>` : ''}
          ${canFix ? `<button type="button" class="fixbtn" data-fix="${esc(m.client_uuid)}">${ic('✏')} ${esc(t('fix'))}</button>` : ''}</div>`;
      });
      const last = store.get('srca.lastSync', null);
      view.innerHTML = `<h1>${ic('📋')} ${esc(t('myEntries'))}</h1>${phoneRows.concat(serverRows).join('') || `<p class="muted">${esc(t('nothingYet'))}</p>`}
        ${others.length - gone ? `<p class="small muted">${ic('📱')} ${esc(t('othersN', others.length - gone))}</p>` : ''}
        ${gone ? `<p class="small muted">${ic('📱')} ${esc(t('loggedOutN', gone))}</p>` : ''}
        <p class="center small muted">${esc(t('lastSent'))}: ${esc(last ? new Date(last).toLocaleString() : t('never'))}</p>`;
      view.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
        if (!confirm(t('removeAsk'))) return;
        await outboxDelete(b.dataset.del); refreshQueue();
      }));
      view.querySelectorAll('[data-fix]').forEach((b) => b.addEventListener('click', () => {
        const m = store.get(mineKey(), []).find((x) => x.client_uuid === b.dataset.fix);
        if (!m) return;
        state.draft = draftFromReport(m); keep(); go('count');
      }));
    },

    // ----- Two versions: pick one -----
    conflict() {
      const item = state.queue.find((i) => i.status === 'conflict' && isMine(i));
      if (!item) return go('list');
      const kind = item.kind || 'water';
      const mine = item.payload;
      const office = item.server;
      const rows = conflictRows(kind, mine, office);
      const card = (cls, title, vals, btn) => `<div class="ver ver--${cls}"><div class="ver__head">${title}</div>
        ${rows.map((r) => `<div class="ver__row${r.differs ? ' ver__row--diff' : ''}"><span class="ver__label">${ic(r.pic)} ${esc(r.label)}</span><strong>${esc(r.fmt(vals[r.key]))}</strong></div>`).join('')}
        ${btn}</div>`;
      view.innerHTML = `<h1>${ic('🤔')} ${esc(t('twoVersions'))}</h1>
        <p class="muted">${esc(t('twoWhy'))}</p>
        <p style="margin:0 0 12px"><strong>${KINDS[kind] ? ic(KINDS[kind].pic) : ''} ${esc(item.project_name || item.label)}</strong></p>
        <div class="versions">
          ${card('mine', `${ic('📱')} ${esc(t('yourPhone'))}`, mine, `<button class="big big--go" type="button" id="keep-mine">${esc(t('keepMine'))}</button>`)}
          ${card('office', `${ic('🏢')} ${esc(t('office'))}${office.updated_by ? ` · ${esc(office.updated_by)}` : ''}`, office, `<button class="big big--outline big--go" type="button" id="keep-office">${esc(t('keepOffice'))}</button>`)}
        </div>`;
      $('#keep-mine').addEventListener('click', async () => {
        item.payload = { ...item.payload, base_version: office.version };
        item.status = 'waiting';
        delete item.server;
        await outboxPut(item);
        toast(t('keptMine'));
        await refreshQueue();
        go(state.queue.some((i) => i.status === 'conflict' && isMine(i)) ? 'conflict' : 'home');
        trySync();
      });
      $('#keep-office').addEventListener('click', async () => {
        updateCachedReport(item.entry_uuid, office);
        await outboxDelete(item.client_uuid);
        toast(t('keptOffice'));
        await refreshQueue();
        go(state.queue.some((i) => i.status === 'conflict' && isMine(i)) ? 'conflict' : 'home');
      });
    },

    // ----- Who is using the phone? (shared phones) -----
    people() {
      const u = me();
      const waitingFor = (id) => state.queue.filter((i) => i.officer_id === id).length;
      const gone = state.queue.filter((i) => i.officer_id && !officerById(i.officer_id)).length;
      view.innerHTML = `<h1>${ic('👥')} ${esc(t('whoUses'))}</h1>
        ${officers().map((o) => `<button class="big ${u && u.id === o.id && !state.locked ? '' : 'big--outline'}" type="button" data-person="${o.id}">
          <span class="ico avatar" aria-hidden="true">${esc((o.name || '?').trim()[0].toUpperCase())}</span>
          <span>${esc(o.name)}${o.expired ? `<small class="sub">${ic('🔑')} ${esc(t('needsLogin'))}</small>` : ''}${waitingFor(o.id) ? `<small class="sub">${ic('📱')} ${esc(t('waitingN', waitingFor(o.id)))}</small>` : ''}</span></button>`).join('')}
        <button class="big big--outline" type="button" id="add-person"><span class="ico">${ic('➕')}</span><span>${esc(t('addPerson'))}<small class="sub">${ic('📶')} ${esc(t('addNeedsSignal'))}</small></span></button>
        ${gone ? `<p class="small muted">${ic('📱')} ${esc(t('loggedOutN', gone))}</p>` : ''}`;
      view.querySelectorAll('[data-person]').forEach((b) => b.addEventListener('click', () => {
        const id = Number(b.dataset.person);
        if (u && u.id === id && !state.locked) return go('home');
        state.pinFor = id; go('pin');
      }));
      $('#add-person').addEventListener('click', addPerson);
    },

    // ----- Type your PIN -----
    pin() {
      const o = officerById(state.pinFor);
      if (!o) return go('people');
      if (!o.pin) {
        // No PIN yet: fine when they are the only person; otherwise they log in again (and then choose one)
        if (officers().length > 1) { state.adding = true; return go('login'); }
        return becomeOfficer(o.id);
      }
      keypad(t('pinEnter'), o.name, async (pin) => {
        if (Date.now() < store.get('srca.pinWait', 0)) { pinMsg(t('pinWait')); return false; }
        if (await pinMatches(pin, o.pin)) { state.pinTries = 0; await becomeOfficer(o.id); return true; }
        state.pinTries = (state.pinTries || 0) + 1;
        if (state.pinTries >= 5) { store.set('srca.pinWait', Date.now() + 30 * 1000); state.pinTries = 0; pinMsg(t('pinWait')); } else pinMsg(t('pinWrong'));
        return false;
      });
    },

    // ----- Choose a PIN (typed twice) -----
    pinset() {
      const o = officerById(state.pinSetFor);
      if (!o) return go('home');
      const again = Boolean(state.pinFirst);
      keypad(again ? t('pinAgain') : t('pinSet'), again ? o.name : `${state.afterPin === 'add' ? `${t('pinFirstYou')} ` : ''}${t('pinWhy')}`, async (pin) => {
        if (!state.pinFirst) { state.pinFirst = pin; render(); return true; }
        if (pin !== state.pinFirst) { state.pinFirst = null; render(); pinMsg(t('pinNoMatch')); return true; }
        state.pinFirst = null;
        setOfficer(o.id, { pin: await hashPin(pin) });
        const after = state.afterPin;
        state.afterPin = null;
        if (after === 'add') { state.adding = true; go('login'); } else go('home');
        return true;
      });
    },
  };

  // Big number pad for PINs. onDone(pin) returns true if it moved on, false to clear and try again.
  function keypad(title, sub, onDone) {
    let digits = '';
    view.innerHTML = `<h1>${ic('🔢')} ${esc(title)}</h1>${sub ? `<p class="muted">${esc(sub)}</p>` : ''}
      <div class="pin-dots" aria-hidden="true"><span></span><span></span><span></span><span></span></div>
      <p class="visually-hidden" id="pin-count" aria-live="polite"></p>
      <p id="pin-msg" class="alert" role="alert" hidden></p>
      <div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-n="${n}">${n}</button>`).join('')}<span></span><button type="button" data-n="0">0</button><button type="button" data-del aria-label="Delete">⌫</button></div>`;
    const dots = view.querySelectorAll('.pin-dots span');
    const show = () => {
      dots.forEach((el, i) => el.classList.toggle('on', i < digits.length));
      const c = $('#pin-count'); if (c) c.textContent = digits.length ? t('pinCount', digits.length) : '';
    };
    view.querySelectorAll('[data-n]').forEach((b) => b.addEventListener('click', async () => {
      if (digits.length >= 4) return;
      digits += b.dataset.n;
      show();
      if (digits.length === 4) {
        const pin = digits;
        const moved = await onDone(pin);
        if (!moved) { digits = ''; show(); }
      }
    }));
    view.querySelector('[data-del]').addEventListener('click', () => { digits = digits.slice(0, -1); show(); });
    // A keyboard (or a screen reader's typing mode) can type the PIN too
    view.onkeydown = (e) => {
      if (/^[0-9]$/.test(e.key)) { const b = view.querySelector(`.keypad [data-n="${e.key}"]`); if (b) { e.preventDefault(); b.click(); } }
      if (e.key === 'Backspace') { e.preventDefault(); view.querySelector('[data-del]').click(); }
    };
  }
  function pinMsg(m) { const el = $('#pin-msg'); if (el) { el.textContent = m; el.hidden = !m; } }

  // Make this officer the one using the phone (after their PIN)
  async function becomeOfficer(id) {
    const o = officerById(id);
    if (!o) return go('people');
    store.set('srca.user', { id: o.id, name: o.name, role: o.role, mfa: o.mfa });
    state.locked = false; state.needLogin = false;
    touch();
    try { state.draft = (await kvGet(draftKey())) || null; } catch (e) { state.draft = null; }
    toast(o.name.split(' ')[0]);
    go('home');
    if (navigator.onLine) { refreshFromServer().then(() => { if (route() === 'home') render(); }); trySync(); }
  }

  // Add another person to this phone. The person using it now picks a PIN first, if they have none.
  function addPerson() {
    const u = me();
    if (u && !(officerById(u.id) || {}).pin) { state.pinSetFor = u.id; state.afterPin = 'add'; return go('pinset'); }
    state.adding = true;
    go('login');
  }

  // Clicks on any [data-go] button move between screens
  view.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });
  function bindLang() { view.querySelectorAll('[data-l]').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.l))); }
  function bindYesNo(apply) {
    view.querySelectorAll('[data-yn]').forEach((b) => b.addEventListener('click', () => {
      apply(b.dataset.yn, b.dataset.v === '1', b); keep(); render();
    }));
  }

  // Which kind of work a sent report is (for its picture and questions)
  function kindOfReport(m) {
    const p = store.get('srca.projects', []).find((x) => String(x.id) === String(m.project_id));
    if (p) return p.type === 'business' ? 'business' : p.category;
    return m.entry_type === 'business_metrics' ? 'business' : 'water';
  }

  // Start fixing a report that was already sent
  function draftFromReport(m) {
    const kind = kindOfReport(m);
    const metrics = {};
    ['people_served', 'employees', 'hours_worked', 'monthly_revenue'].forEach((k) => { if (m[k] != null) metrics[k] = Number(m[k]); });
    return {
      mode: 'edit', entry_uuid: m.client_uuid, base_version: m.version, kind,
      project_id: m.project_id, project_name: m.project, metrics, graduate: Boolean(m.graduate_started_business),
      date: String(m.entry_date).slice(0, 10), note: m.note || '', photos: [], gps: null, gpsState: 'no',
    };
  }

  // The rows shown on the "two versions" screen; differing rows are highlighted
  function conflictRows(kind, mine, office) {
    const num = (v) => (v == null || v === '' ? '—' : String(v));
    const rows = questions(kind).map((q) => ({ key: q.key, pic: q.pic, label: q.text, fmt: num }));
    if (kind === 'business') rows.push({ key: 'graduate_started_business', pic: '🚀', label: t('graduate'), fmt: (v) => (v ? t('yes') : t('no')) });
    rows.push({ key: 'entry_date', pic: '📅', label: t('date'), fmt: (v) => String(v || '').slice(0, 10) });
    rows.push({ key: 'note', pic: '💬', label: t('noteShort'), fmt: (v) => (v ? String(v) : '—') });
    return rows.map((r) => ({ ...r, differs: String(mine[r.key] == null ? '' : mine[r.key]) !== String(office[r.key] == null ? '' : office[r.key]) }));
  }

  // Save a fix: queued like a report, sent when there is signal
  async function saveEdit() {
    const d = state.draft;
    const kind = KINDS[d.kind];
    const val = (k) => (d.metrics[k] == null ? '' : d.metrics[k]);
    const payload = {
      base_version: d.base_version,
      entry_date: d.date,
      people_served: kind.biz ? '' : val('people_served'),
      employees: kind.biz ? val('employees') : '',
      hours_worked: kind.biz ? val('hours_worked') : '',
      monthly_revenue: kind.biz ? val('monthly_revenue') : '',
      graduate_started_business: Boolean(kind.biz && d.graduate),
      note: d.note.trim(),
    };
    const item = { client_uuid: `edit:${d.entry_uuid}`, op: 'update', entry_uuid: d.entry_uuid, status: 'waiting', savedAt: Date.now(), label: d.project_name, project_name: d.project_name, kind: d.kind, payload, officer_id: me().id };
    try { await outboxPut(item); } catch (ex) { toast(t('phoneFull')); return; }
    dropDraft();
    state.lastSave = 'edit';
    await refreshQueue();
    go('done');
    trySync();
  }

  // Returns a problem to show, or '' when every photo's consent questions are answered correctly
  function photoProblem(photos) {
    for (const p of photos) {
      if (p.person == null || (p.person && p.saidYes == null) || (p.saidYes && p.child == null) || (p.child && p.parentYes == null)) return t('answer');
      if (p.person && (p.saidYes === false || (p.child && p.parentYes === false))) return t('cannotUse');
      if (p.person && (!p.name.trim() || (p.child && !p.parentName.trim()))) return t('needName');
    }
    return '';
  }

  // Turn the draft into the same outbox item / API payload the server already accepts
  async function saveDraft() {
    const d = state.draft;
    const kind = KINDS[d.kind];
    const hasNumbers = Object.values(d.metrics).some((v) => Number(v) > 0);
    const consents = d.photos.filter((p) => p.person).map((p) => ({
      person_name: p.name.trim(), consent_given: Boolean(p.saidYes), is_child: Boolean(p.child), guardian_name: p.child ? p.parentName.trim() : '',
    }));
    let entryType = kind.type;
    if (!kind.biz && !hasNumbers && consents.length && (d.note.trim() || d.voice)) entryType = 'story';
    // Voice: the officer's note, and each person (or parent) saying YES
    const audio = [];
    if (d.voice) audio.push({ id: d.voice.id, kind: 'note', seconds: d.voice.seconds, data: d.voice.data });
    d.photos.forEach((p) => {
      if (!p.person || !p.consentAudio || !(p.child ? p.parentYes : p.saidYes)) return;
      const who = p.child ? `${p.parentName.trim()} (parent of ${p.name.trim()})` : p.name.trim();
      audio.push({ id: p.consentAudio.id, kind: 'consent', person_name: who, seconds: p.consentAudio.seconds, data: p.consentAudio.data });
    });
    const payload = {
      client_uuid: d.client_uuid,
      project_id: Number(d.project_id),
      entry_type: entryType,
      entry_date: d.date,
      latitude: d.gps ? d.gps.lat : null,
      longitude: d.gps ? d.gps.lng : null,
      people_served: kind.biz || d.metrics.people_served == null ? '' : d.metrics.people_served,
      employees: !kind.biz || d.metrics.employees == null ? '' : d.metrics.employees,
      hours_worked: !kind.biz || d.metrics.hours_worked == null ? '' : d.metrics.hours_worked,
      monthly_revenue: !kind.biz || d.metrics.monthly_revenue == null ? '' : d.metrics.monthly_revenue,
      graduate_started_business: Boolean(kind.biz && d.graduate),
      note: d.note.trim(),
      consents,
      photo_count: d.photos.length, // the photos themselves follow one by one (see sendCreate)
      audio_count: audio.length, // then the voice clips
      // Photos of things (a tank, a bathroom) need no consent; tells the server they show no people
      photos_without_people: d.photos.some((p) => p.person === false),
    };
    const item = {
      client_uuid: d.client_uuid, op: 'create', status: 'waiting', savedAt: Date.now(), label: d.project_name, project_name: d.project_name, kind: d.kind, payload,
      photos: d.photos.map((p) => ({ id: uuid(), data: p.data, person: p.person })), created: false, sentPhotos: [],
      audio, sentAudio: [], officer_id: me().id,
    };
    try {
      await outboxPut(item);
    } catch (ex) { toast(t('phoneFull')); return; }
    dropDraft();
    state.lastSave = 'create';
    await refreshQueue();
    go('done');
    trySync();
  }

  // Log out = remove the person using the phone. Their unsent reports stay and send when they log in here again.
  async function logout() {
    const u = me();
    if (!u) return go('login');
    const waiting = state.queue.filter(isMine).length;
    if (waiting && !confirm(t('logoutAsk2', waiting))) return;
    // Older reports saved before shared phones belong to this person
    for (const i of state.queue.filter((x) => !x.officer_id)) { i.officer_id = u.id; await outboxPut(i).catch(() => {}); }
    try { await api('/api/field/logout', { method: 'POST' }); } catch (e) { /* offline is fine: an admin can sign the phone out */ }
    try { await fetch('/logout', { method: 'POST', credentials: 'same-origin' }); } catch (e) { /* offline is fine */ }
    stopRecording(true);
    kvDel(draftKey()).catch(() => {});
    state.draft = null;
    saveOfficers(officers().filter((o) => o.id !== u.id));
    localStorage.removeItem('srca.user');
    localStorage.removeItem(`srca.mine.${u.id}`);
    state.locked = false;
    await refreshQueue();
    go(officers().length ? 'people' : 'login');
  }

  // ---------- start ----------
  window.addEventListener('online', () => { paint(); trySync(); });
  // Wi-Fi came on (or off): photos waiting for Wi-Fi may go now
  if (navigator.connection && navigator.connection.addEventListener) {
    navigator.connection.addEventListener('change', () => { paint(); trySync(); if (route() === 'home') render(); });
  }
  document.addEventListener('click', touch, true);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    maybeLock();
    if (state.locked) render();
  });
  window.addEventListener('offline', () => { paint(); if (route() === 'home') render(); });
  setInterval(trySync, 60 * 1000);

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/field/sw.js', { scope: '/field/' }).catch(() => {});
  }

  // A phone updated from version 3: the person already logged in becomes the first person on the phone
  async function upgradeFromV3() {
    const u = me();
    if (!u || officers().length) return;
    saveOfficers([{ id: u.id, name: u.name, role: u.role, mfa: u.mfa, token: null, pin: null, expired: false }]);
    // Reports already waiting on the phone are theirs
    try { for (const i of await outboxAll()) { if (!i.officer_id) { i.officer_id = u.id; await outboxPut(i); } } } catch (e) { /* none */ }
    const oldMine = localStorage.getItem('srca.mine');
    if (oldMine) { localStorage.setItem(mineKey(), oldMine); localStorage.removeItem('srca.mine'); }
    try {
      const old = await kvGet('draft');
      if (old) { await kvSet(draftKey(), old); await kvDel('draft'); }
    } catch (e) { /* nothing to move */ }
  }

  (async function start() {
    await upgradeFromV3();
    maybeLock();
    try { state.draft = (await kvGet(draftKey())) || null; } catch (e) { state.draft = null; }
    try { state.queue = await outboxAll(); } catch (e) { state.queue = []; }
    if (navigator.onLine && me()) {
      try {
        const r = await api('/api/field/me');
        const u = me();
        if (r.ok && r.body.user.id === u.id) { store.set('srca.user', r.body.user); state.needLogin = false; setOfficer(u.id, { expired: false }); }
        // Expired login: keep the saved user so the app still works offline; reports wait until they log in again
        else if (r.status === 401) markLoggedOut();
      } catch (e) { /* offline or server down: use saved user */ }
    }
    render();
    if (me()) { await refreshFromServer(); render(); trySync(); }
  }());
}());
