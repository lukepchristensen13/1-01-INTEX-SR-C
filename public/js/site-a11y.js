/*
 * Accessibility helpers for the public site and the admin workspace.
 *  1. "Listen" button: reads the main part of the page aloud (see read-aloud.js).
 *  2. Wide tables that scroll sideways can be reached and scrolled with the keyboard.
 *  3. Admin only: a warning 2 minutes before the 30-minute automatic log-out, with a button
 *     to stay logged in (WCAG 2.2.1 Timing adjustable).
 */
(function () {
  // 1. Listen
  var btn = document.getElementById('listen-page');
  if (btn && window.ReadAloud && window.ReadAloud.supported) {
    var label = btn.querySelector('.listen__text');
    var hint = btn.querySelector('.visually-hidden');
    // Labels come from the page, so they are already in the visitor's language
    var offLabel = label.textContent, offHint = hint ? hint.textContent : '';
    var onLabel = btn.getAttribute('data-stop') || 'Stop', onHint = btn.getAttribute('data-stop-hint') || ' reading aloud';
    var setState = function (on) {
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      label.textContent = on ? onLabel : offLabel;
      if (hint) hint.textContent = on ? onHint : offHint;
    };
    btn.hidden = false;
    btn.addEventListener('click', function () {
      if (btn.getAttribute('aria-pressed') === 'true') { window.ReadAloud.stop(); return; }
      setState(true);
      window.ReadAloud.start(document.getElementById('main') || document.body, { onDone: function () { setState(false); } });
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && btn.getAttribute('aria-pressed') === 'true') window.ReadAloud.stop(); });
  }

  // 2. Scrolling tables: focusable region with a name, so keyboard users can scroll them
  function markScrollers() {
    document.querySelectorAll('.table-wrap').forEach(function (w) {
      var scrolls = w.scrollWidth > w.clientWidth + 2;
      if (scrolls && !w.hasAttribute('tabindex')) {
        var cap = w.querySelector('caption');
        var section = w.closest('section');
        var heading = section ? section.querySelector('h1,h2,h3') : null;
        w.tabIndex = 0;
        w.setAttribute('role', 'region');
        w.setAttribute('aria-label', ((cap || heading) ? (cap || heading).textContent.trim() + ' ' : '') + '(table, scrolls sideways)');
      }
    });
  }
  markScrollers();
  window.addEventListener('resize', function () { clearTimeout(markScrollers.t); markScrollers.t = setTimeout(markScrollers, 200); });

  // 3. Admin session warning
  var timeout = document.body.getAttribute('data-session-minutes');
  if (timeout) {
    var minutes = Number(timeout);
    var warnAt = (minutes - 2) * 60 * 1000;
    var timer = null;
    var box = null;
    var schedule = function () { clearTimeout(timer); timer = setTimeout(warn, warnAt); };
    var warn = function () {
      if (box) return;
      box = document.createElement('div');
      box.className = 'timeout-warning';
      box.setAttribute('role', 'alertdialog');
      box.setAttribute('aria-labelledby', 'timeout-text');
      box.innerHTML = '<p id="timeout-text"><strong>You will be logged out in 2 minutes</strong> because nothing has happened for a while. Unsaved changes would be lost.</p>'
        + '<button type="button" class="btn btn--green" id="stay-in">Stay logged in</button>';
      document.body.appendChild(box);
      var stay = box.querySelector('#stay-in');
      var back = document.activeElement;
      stay.focus();
      stay.addEventListener('click', function () {
        fetch('/admin/ping', { credentials: 'same-origin' }).then(function (r) {
          if (r.ok) { box.remove(); box = null; schedule(); if (back && back.focus) back.focus(); }
          else window.location.href = '/login';
        });
      });
    };
    schedule();
  }
}());
