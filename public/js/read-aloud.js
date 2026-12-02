/*
 * Read aloud: reads the page (or the field app screen) out loud with the voice built into the
 * phone or computer (the browser's Web Speech API). Free, nothing is sent anywhere, and it works
 * offline once the device has an English voice installed (Android and iPhone include one).
 *
 * It reads one block at a time (a heading, a paragraph, a button...) and highlights the block it is
 * reading, which also helps people with low vision or dyslexia follow along.
 * There is no Pijin voice on phones yet, so Pijin text is read with an English voice.
 *
 * Used by: public site + admin (public/js/site-a11y.js) and the field app (public/field/app.js).
 *   ReadAloud.supported            -> false if the device can't speak
 *   ReadAloud.start(rootElement, { onDone })   ReadAloud.stop()   ReadAloud.speaking()
 */
(function () {
  var synth = window.speechSynthesis;
  var supported = Boolean(synth && window.SpeechSynthesisUtterance);
  var BLOCKS = 'h1,h2,h3,h4,h5,h6,p,li,dt,dd,th,td,caption,figcaption,label,legend,button,summary,blockquote,a,.status,.row,.tile,.choice,div';
  var SKIP = 'script,style,noscript,svg,template,audio,video,select,textarea,input,[hidden],[aria-hidden="true"],.listen,.skip';
  var queue = [];
  var current = null;
  var session = 0;
  var onDone = null;

  function pickVoice() {
    var voices = synth.getVoices() || [];
    var english = voices.filter(function (v) { return /^en(-|_|$)/i.test(v.lang); });
    var order = ['en-AU', 'en-NZ', 'en-GB', 'en-US'];
    for (var i = 0; i < order.length; i += 1) {
      var local = english.filter(function (v) { return v.lang.replace('_', '-') === order[i] && v.localService; })[0];
      if (local) return local; // a voice on the device works with no signal
    }
    return english.filter(function (v) { return v.localService; })[0] || english[0] || null;
  }

  function visible(el) {
    if (el.closest(SKIP)) return false;
    var s = getComputedStyle(el);
    return s.display !== 'none' && s.visibility !== 'hidden';
  }

  // Group the text into blocks, in reading order: [{ el, text }]
  function collect(root) {
    var out = [];
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var node;
    while ((node = walker.nextNode())) {
      var text = node.nodeValue.replace(/\s+/g, ' ');
      if (!text.trim() || !node.parentElement || !visible(node.parentElement)) continue;
      var block = node.parentElement.closest(BLOCKS) || node.parentElement;
      var last = out[out.length - 1];
      // Parts of one block that sit in different elements (a title and its line, a button and its count) get a pause between them
      if (last && last.el === block) last.text += (last.from !== node.parentElement ? '. ' : '') + text;
      else out.push({ el: block, text: text });
      out[out.length - 1].from = node.parentElement;
    }
    return out.map(function (b) { return { el: b.el, text: b.text.replace(/[→↗←]/g, '').replace(/\s*\.\s*\.\s*/g, '. ').replace(/([.!?:])\.\s/g, '$1 ').replace(/\s+/g, ' ').trim() }; }).filter(function (b) { return b.text.length > 1; });
  }

  function clearMark() {
    if (current && current.el) current.el.classList.remove('reading');
  }

  function next(id) {
    if (id !== session) return;
    clearMark();
    current = queue.shift();
    if (!current) { var done = onDone; onDone = null; if (done) done(); return; }
    current.el.classList.add('reading');
    if (current.el.scrollIntoView) current.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    var u = new SpeechSynthesisUtterance(current.text);
    var v = pickVoice();
    if (v) u.voice = v;
    u.lang = v ? v.lang : 'en-AU';
    u.rate = 0.95; // a little slower than normal: clearer for people reading in a second language
    u.onend = function () { next(id); };
    u.onerror = function () { next(id); };
    synth.speak(u);
  }

  function start(root, opts) {
    if (!supported) return false;
    stop();
    session += 1;
    onDone = (opts && opts.onDone) || null;
    queue = collect(root || document.body);
    synth.cancel();
    next(session);
    return true;
  }

  function stop() {
    session += 1;
    queue = [];
    clearMark();
    current = null;
    if (supported) synth.cancel();
    var done = onDone; onDone = null;
    if (done) done();
  }

  if (supported) {
    synth.getVoices(); // voices load in the background on some phones
    window.addEventListener('pagehide', stop);
  }
  window.ReadAloud = { supported: supported, start: start, stop: stop, speaking: function () { return Boolean(current); } };
}());
