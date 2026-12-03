// "Use these suggestions": copies the AI triage suggestions into the record form.
// Staff still review and press Save; nothing is saved by this button.
(function () {
  var btn = document.querySelector('[data-apply-triage]');
  var form = document.querySelector('[data-triage-form]');
  if (!btn || !form) return;
  btn.addEventListener('click', function () {
    var set = function (name, value) {
      var el = form.querySelector('[name="' + name + '"]');
      if (el && value !== '' && el.querySelector('option[value="' + value + '"]')) el.value = value;
    };
    set('inquiry_type', btn.dataset.type);
    set('owner_user_id', btn.dataset.owner);
    set('triage_value', btn.dataset.value);
    set('triage_spam', btn.dataset.spam);
    var pillars = (btn.dataset.pillars || '').split(',').filter(Boolean);
    if (pillars.length) {
      form.querySelectorAll('input[name="pillar_ids"]').forEach(function (box) { box.checked = pillars.indexOf(box.value) !== -1; });
    }
    btn.textContent = 'Suggestions added. Review, then Save Changes';
    var save = form.querySelector('button[type="submit"]:not([name])');
    if (save) save.focus();
  });
})();
