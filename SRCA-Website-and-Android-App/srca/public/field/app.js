// SRCA Field App (installable PWA for low-cost Android phones)
// - Entries are saved on the phone first (IndexedDB "outbox"), then sent when there is signal.
// - Each entry has its own id (client_uuid), so sending twice never makes a duplicate.
// - Photos are shrunk on the phone before saving to keep data costs low.
(function () {
  'use strict';

  // ---------- small helpers ----------
  const $ = (sel) => document.querySelector(sel);
  const store = {
    get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } },
    set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
  };
  const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in local time
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (crypto.getRandomValues(new Uint8Array(1))[0] & 15);
      return (c === 'x' ? r : (r & 3) | 8).toString(16);
    }));
  const TYPE_LABEL = { visit: 'Visit', people_served: 'People served', business_metrics: 'Business numbers', story: 'Story' };

  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => { t.hidden = true; }, 3500);
  }

  function show(name) {
    document.querySelectorAll('.screen').forEach((s) => { s.hidden = s.id !== `screen-${name}`; });
    window.scrollTo(0, 0);
    if (name === 'home') renderHome();
  }

  // ---------- IndexedDB outbox ----------
  let dbPromise;
  function idb() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open('srca-field', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('outbox', { keyPath: 'client_uuid' });
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return dbPromise;
  }
  async function outbox(mode, fn) {
    const db = await idb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('outbox', mode);
      const result = fn(tx.objectStore('outbox'));
      tx.oncomplete = () => resolve(result && 'result' in result ? result.result : undefined);
      tx.onerror = () => reject(tx.error);
    });
  }
  const outboxAll = () => outbox('readonly', (s) => s.getAll());
  const outboxPut = (item) => outbox('readwrite', (s) => s.put(item));
  const outboxDelete = (id) => outbox('readwrite', (s) => s.delete(id));

  // ---------- network status ----------
  function updateNet() {
    const pill = $('#net');
    pill.textContent = navigator.onLine ? 'Online' : 'Offline';
    pill.className = `pill ${navigator.onLine ? 'pill--on' : 'pill--off'}`;
  }

  async function api(path, opts = {}) {
    const res = await fetch(path, {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      ...opts,
    });
    let body = null;
    try { body = await res.json(); } catch (e) { /* no body */ }
    return { status: res.status, ok: res.ok, body };
  }

  // ---------- login ----------
  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#login-error');
    err.hidden = true;
    if (!navigator.onLine) { err.textContent = 'You need signal to log in.'; err.hidden = false; return; }
    const f = e.target;
    try {
      const r = await api('/api/field/login', { method: 'POST', body: JSON.stringify({ email: f.email.value, password: f.password.value, code: f.code.value }) });
      if (r.body && r.body.mfaRequired) $('#code-wrap').hidden = false;
      if (!r.ok) throw new Error((r.body && r.body.error) || 'Could not log in.');
      store.set('srca.user', r.body.user);
      f.reset();
      await refreshFromServer();
      show('home');
      trySync();
    } catch (ex) {
      err.textContent = ex.message; err.hidden = false;
    }
  });

  $('#logout').addEventListener('click', async () => {
    const waiting = (await outboxAll()).length;
    if (waiting && !confirm(`${waiting} entries are still on this phone. They will be sent after the next person logs in. Log out?`)) return;
    try { await fetch('/logout', { method: 'POST', credentials: 'same-origin' }); } catch (e) { /* offline is fine */ }
    localStorage.removeItem('srca.user');
    localStorage.removeItem('srca.mine');
    show('login');
  });

  // ---------- data from the server (cached for offline use) ----------
  async function refreshFromServer() {
    if (!navigator.onLine) return;
    try {
      const [projects, mine, overdue] = await Promise.all([
        api('/api/field/projects'), api('/api/field/my-entries'), api('/api/field/overdue'),
      ]);
      if (projects.status === 401) return;
      if (projects.ok) store.set('srca.projects', projects.body);
      if (mine.ok) store.set('srca.mine', mine.body);
      if (overdue.ok) store.set('srca.overdue', overdue.body);
    } catch (e) { /* stay with cached data */ }
  }

  // ---------- home screen ----------
  async function renderHome() {
    const user = store.get('srca.user', null);
    $('#hello').textContent = user ? `Hello, ${user.name.split(' ')[0]}` : 'Hello';

    const items = await outboxAll();
    const waiting = items.filter((i) => i.status !== 'error').length;
    const banner = $('#outbox-banner');
    if (waiting) {
      banner.hidden = false;
      banner.innerHTML = '';
      const b = document.createElement('strong');
      b.textContent = `${waiting} ${waiting === 1 ? 'entry' : 'entries'} saved on this phone.`;
      banner.append(b, document.createTextNode(navigator.onLine ? ' Sending now…' : ' They send by themselves when you have signal.'));
    } else {
      banner.hidden = true;
    }

    const overdue = store.get('srca.overdue', []);
    const od = $('#overdue');
    od.hidden = !overdue.length;
    if (overdue.length) {
      od.textContent = `${overdue.length} water ${overdue.length === 1 ? 'station has' : 'stations have'} had no visit in 90+ days: ${overdue.slice(0, 3).map((o) => o.name).join(', ')}${overdue.length > 3 ? '…' : ''}`;
    }

    const list = $('#entries');
    list.innerHTML = '';
    const rows = items.map((i) => ({ what: i.label, tag: i.status === 'error' ? 'error' : 'phone', text: i.status === 'error' ? 'Needs fix' : 'On phone', why: i.error }))
      .concat(store.get('srca.mine', []).map((m) => ({
        what: `${TYPE_LABEL[m.entry_type] || m.entry_type} · ${m.project}`,
        tag: m.review_status,
        text: { approved: 'Approved', pending: 'Waiting', rejected: 'Needs fix' }[m.review_status] || m.review_status,
        why: m.review_comment,
      })));
    rows.slice(0, 15).forEach((r) => {
      const li = document.createElement('li');
      const what = document.createElement('span'); what.className = 'what'; what.textContent = r.what;
      if (r.why) { const w = document.createElement('span'); w.className = 'why'; w.textContent = r.why; what.appendChild(w); }
      const tag = document.createElement('span'); tag.className = `tag tag--${r.tag}`; tag.textContent = r.text;
      li.append(what, tag);
      list.appendChild(li);
    });
    if (!rows.length) {
      const li = document.createElement('li'); li.textContent = 'No entries yet.'; list.appendChild(li);
    }
    const last = store.get('srca.lastSync', null);
    $('#last-sync').textContent = last ? `Last sent to office: ${new Date(last).toLocaleString()}` : '';
  }

  // ---------- entry form ----------
  let mode = 'visit';
  let photos = [];   // data URLs (already compressed)
  let gps = null;

  document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => {
    const go = b.dataset.go;
    if (go === 'visit' || go === 'business') openForm(go); else show(go);
  }));

  function openForm(which) {
    mode = which;
    const form = $('#entry-form');
    form.reset();
    photos = []; renderThumbs();
    $('#people').innerHTML = '';
    $('#form-error').hidden = true;
    form.entry_date.value = today();
    $('#form-title').textContent = which === 'business' ? 'Log business numbers' : 'Record a visit';
    $('#type-wrap').hidden = which === 'business';
    $('#business-wrap').hidden = which !== 'business';
    $('#people-wrap').hidden = which === 'business';

    const projects = store.get('srca.projects', []).filter((p) => (which === 'business' ? p.type === 'business' : p.type !== 'business'));
    const sel = $('#project');
    sel.innerHTML = '';
    const first = document.createElement('option');
    first.value = ''; first.textContent = projects.length ? 'Choose one' : 'No list yet: connect once to download it';
    sel.appendChild(first);
    projects.forEach((p) => {
      const o = document.createElement('option');
      o.value = p.id; o.textContent = `${p.name}${p.village ? ` (${p.village})` : ''}`;
      sel.appendChild(o);
    });
    show('form');
    getLocation();
  }

  function getLocation() {
    gps = null;
    const out = $('#gps');
    if (!navigator.geolocation) { out.textContent = 'This phone has no GPS. That is OK.'; return; }
    out.textContent = 'Getting location…';
    // Low accuracy saves battery; we only need village level
    navigator.geolocation.getCurrentPosition(
      (pos) => { gps = { lat: pos.coords.latitude, lng: pos.coords.longitude }; out.textContent = 'Location saved. Shown publicly at village level only.'; },
      () => { out.textContent = 'No location found. That is OK, you can still save.'; },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 10 * 60 * 1000 }
    );
  }

  // Shrink a photo to max 1280px wide and ~60% JPEG quality (about 100–200 KB)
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
        resolve(c.toDataURL('image/jpeg', 0.6));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read that photo.')); };
      img.src = url;
    });
  }

  $('#photo-input').addEventListener('change', async (e) => {
    for (const file of Array.from(e.target.files).slice(0, 6 - photos.length)) {
      try { photos.push(await compress(file)); } catch (ex) { toast(ex.message); }
    }
    e.target.value = '';
    renderThumbs();
    if (photos.length && !$('#people').children.length) addPerson();
  });

  function renderThumbs() {
    const wrap = $('#thumbs');
    wrap.innerHTML = '';
    photos.forEach((src, i) => {
      const fig = document.createElement('figure');
      const img = document.createElement('img'); img.src = src; img.alt = `Photo ${i + 1}`;
      const del = document.createElement('button'); del.type = 'button'; del.textContent = '×'; del.setAttribute('aria-label', `Remove photo ${i + 1}`);
      del.addEventListener('click', () => { photos.splice(i, 1); renderThumbs(); });
      fig.append(img, del); wrap.appendChild(fig);
    });
  }

  function addPerson() {
    const node = $('#person-tpl').content.firstElementChild.cloneNode(true);
    const child = node.querySelector('[data-f="is_child"]');
    child.addEventListener('change', () => { node.querySelector('.guardian').hidden = !child.checked; });
    node.querySelector('.remove').addEventListener('click', () => node.remove());
    $('#people').appendChild(node);
    node.querySelector('input').focus();
  }
  $('#add-person').addEventListener('click', addPerson);

  function readPeople() {
    return Array.from(document.querySelectorAll('#people .person')).map((p) => ({
      person_name: p.querySelector('[data-f="person_name"]').value.trim(),
      consent_given: p.querySelector('[data-f="consent_given"]').checked,
      is_child: p.querySelector('[data-f="is_child"]').checked,
      guardian_name: p.querySelector('[data-f="guardian_name"]').value.trim(),
    })).filter((p) => p.person_name);
  }

  $('#entry-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const err = $('#form-error');
    const people = readPeople();
    const type = mode === 'business' ? 'business_metrics' : f.entry_type.value;

    const problems = [];
    if (!f.project_id.value) problems.push('Choose a project or business.');
    if (!f.entry_date.value) problems.push('Add the date.');
    if ((photos.length || type === 'story') && !people.length) problems.push('Add each person in the photos or story, and ask if they agree.');
    people.filter((p) => p.is_child && !p.guardian_name).forEach((p) => problems.push(`Add the guardian who agreed for ${p.person_name}.`));
    if (problems.length) { err.textContent = problems.join(' '); err.hidden = false; err.scrollIntoView({ block: 'center' }); return; }

    const projectName = f.project_id.options[f.project_id.selectedIndex].textContent;
    const item = {
      client_uuid: uuid(),
      status: 'waiting',
      savedAt: Date.now(),
      label: `${TYPE_LABEL[type]} · ${projectName}`,
      payload: {
        project_id: Number(f.project_id.value),
        entry_type: type,
        entry_date: f.entry_date.value,
        latitude: gps ? gps.lat : null,
        longitude: gps ? gps.lng : null,
        people_served: f.people_served.value,
        employees: f.employees.value,
        hours_worked: f.hours_worked.value,
        monthly_revenue: f.monthly_revenue.value,
        graduate_started_business: f.graduate_started_business.checked,
        note: f.note.value.trim(),
        consents: people,
        photos: photos.slice(),
      },
    };
    item.payload.client_uuid = item.client_uuid;
    try {
      await outboxPut(item);
    } catch (ex) {
      err.textContent = 'The phone is full. Delete some photos from the phone and try again.'; err.hidden = false; return;
    }
    toast('Saved on phone');
    show('home');
    trySync();
  });

  // ---------- sending to the office ----------
  let syncing = false;
  async function trySync() {
    if (syncing || !navigator.onLine || !store.get('srca.user', null)) return;
    syncing = true;
    let sent = 0;
    try {
      const items = (await outboxAll()).filter((i) => i.status !== 'error').sort((a, b) => a.savedAt - b.savedAt);
      for (const item of items) {
        let r;
        try {
          r = await api('/api/field/entries', { method: 'POST', body: JSON.stringify(item.payload) });
        } catch (netErr) {
          break; // signal dropped: try again later, nothing lost
        }
        if (r.ok) {
          await outboxDelete(item.client_uuid);
          sent += 1;
        } else if (r.status === 401) {
          toast('Please log in again to send your entries.');
          show('login');
          break;
        } else if (r.status === 400) {
          item.status = 'error';
          item.error = ((r.body && r.body.errors) || ['Something is missing.']).join(' ');
          await outboxPut(item);
        } else {
          break; // server problem: try again later
        }
      }
      if (sent) {
        store.set('srca.lastSync', Date.now());
        toast(`${sent} ${sent === 1 ? 'entry' : 'entries'} sent to the office`);
      }
      await refreshFromServer();
    } finally {
      syncing = false;
      if (!$('#screen-home').hidden) renderHome();
    }
  }

  // ---------- start ----------
  window.addEventListener('online', () => { updateNet(); trySync(); });
  window.addEventListener('offline', () => { updateNet(); renderHome(); });
  setInterval(trySync, 60 * 1000);
  updateNet();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/field/sw.js', { scope: '/field/' }).catch(() => {});
  }

  (async function start() {
    let user = store.get('srca.user', null);
    if (navigator.onLine) {
      try {
        const me = await api('/api/field/me');
        if (me.ok) { user = me.body.user; store.set('srca.user', user); }
        else if (me.status === 401) { user = null; localStorage.removeItem('srca.user'); }
      } catch (e) { /* offline or server down: use saved user */ }
    }
    if (!user) { show('login'); return; }
    show('home');
    await refreshFromServer();
    renderHome();
    trySync();
  })();
})();
