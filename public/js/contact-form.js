// Contact form: show "giving range" only to donors and funders, and "university and program"
// only to universities. Without JavaScript every field simply stays visible.
(function () {
  var form = document.querySelector('form[action="/contact"]');
  if (!form) return;
  var type = form.querySelector('select[name="inquiry_type"]');
  var orgNeeded = ['funder', 'university', 'business'];
  function update() {
    var t = type.value;
    form.querySelectorAll('[data-show-for]').forEach(function (el) {
      var show = !t || el.getAttribute('data-show-for').split(' ').indexOf(t) !== -1;
      // Unknown type yet: keep the fields hidden until they pick one
      el.hidden = !t ? true : !show;
    });
    // The hint wording lives in the page (so it is translated); this just picks which one shows
    var which = !t ? 'any' : orgNeeded.indexOf(t) !== -1 ? 'req' : 'opt';
    form.querySelectorAll('[data-org]').forEach(function (el) { el.hidden = el.getAttribute('data-org') !== which; });
  }
  type.addEventListener('change', update);
  update();
})();
