/*
 * app-strptime.js — browser hydration for the strptime.dev parser.
 * Deployed as /app.js on strptime.dev. Uses the shared core.js engine.
 *
 * The home tool generates the live Python snippet as you type and shows a
 * constantly-ticking reference time (mirroring strftime.dev). On content
 * pages (no #in-string) it only wires whole-row navigation.
 */
(function () {
  if (typeof STRFTIME === 'undefined') return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  // Full-row clickability for the docs / example reference tables (these pages
  // have no parser inputs, so this runs before the early return below).
  $$('[data-href]').forEach(function (row) {
    row.addEventListener('click', function () { location.href = row.getAttribute('data-href'); });
  });

  var inString = $('#in-string');
  var inFormat = $('#in-format');
  if (!inString || !inFormat) return;

  var pySnip = $('#py-snippet');
  var nowLine = $('#now-line');
  var localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  var params = new URLSearchParams(location.search);
  if (params.has('s')) inString.value = params.get('s');
  if (params.has('f')) inFormat.value = params.get('f');

  // Live Python snippet from the two inputs.
  function paint() {
    if (pySnip) pySnip.textContent = 'datetime.strptime(' + JSON.stringify(inString.value) + ', ' + JSON.stringify(inFormat.value) + ')';
  }

  // Constantly-ticking reference time (current time in the visitor's zone).
  function tick() {
    if (!nowLine) return;
    var ctx = STRFTIME.buildContext(new Date(), { timeZone: localZone });
    nowLine.textContent = 'Reference time: ' +
      STRFTIME.render('%Y-%m-%d %H:%M:%S', ctx).output + ' (' + localZone + ')';
  }

  function syncUrl() {
    var p = new URLSearchParams();
    p.set('s', inString.value);
    p.set('f', inFormat.value);
    history.replaceState(null, '', location.pathname + '?' + p.toString());
  }

  /* ---------- caret in the format box -> highlight its reference row ---------- */

  // True when .app is stacked single-column (see styles.css @media max-width:900px).
  // In that layout the reference table sits far below the input, so scrolling the
  // highlighted row into view would yank the viewport off the format box.
  var stacked = window.matchMedia('(max-width: 900px)');

  function tokenAtCaret() {
    var caret = inFormat.selectionStart;
    if (caret == null) return null;
    var pos = 0, token = null;
    STRFTIME.tokenize(inFormat.value).forEach(function (seg) {
      var len = seg.raw.length;
      if (seg.type === 'directive' && caret > pos && caret <= pos + len) token = seg.token;
      pos += len;
    });
    return token;
  }

  function highlightDocs() {
    var token = tokenAtCaret();
    var target = null;
    $$('[data-row-token]').forEach(function (row) {
      var on = row.getAttribute('data-row-token') === token;
      row.classList.toggle('hl', on);
      if (on) target = row;
    });
    // Highlight always; only scroll on the desktop (side-by-side) layout.
    if (target && target.scrollIntoView && !stacked.matches) target.scrollIntoView({ block: 'nearest' });
  }

  function onChange() { paint(); syncUrl(); highlightDocs(); }

  function insertAtCaret(token) {
    var el = inFormat;
    var start = el.selectionStart != null ? el.selectionStart : el.value.length;
    var end = el.selectionEnd != null ? el.selectionEnd : el.value.length;
    el.value = el.value.slice(0, start) + token + el.value.slice(end);
    var pos = start + token.length;
    el.focus(); el.setSelectionRange(pos, pos);
    onChange();
  }

  inString.addEventListener('input', onChange);
  inFormat.addEventListener('input', onChange);
  inFormat.addEventListener('click', highlightDocs);
  inFormat.addEventListener('keyup', function (e) {
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].indexOf(e.key) >= 0) highlightDocs();
  });

  var clrS = $('#clr-string'), clrF = $('#clr-format');
  if (clrS) clrS.addEventListener('click', function () { inString.value = ''; inString.focus(); onChange(); });
  if (clrF) clrF.addEventListener('click', function () { inFormat.value = ''; inFormat.focus(); onChange(); });

  $$('[data-insert]').forEach(function (el) {
    el.addEventListener('click', function (e) { e.preventDefault(); insertAtCaret(el.getAttribute('data-insert')); });
  });
  $$('[data-pair]').forEach(function (el) {
    el.addEventListener('click', function (e) {
      e.preventDefault();
      var parts = el.getAttribute('data-pair').split('|||');
      inString.value = parts[0]; inFormat.value = parts[1]; onChange();
    });
  });
  $$('[data-copy]').forEach(function (el) {
    el.addEventListener('click', function () {
      var t = el.getAttribute('data-copy');
      var text = t === 'string' ? inString.value
        : t === 'format' ? inFormat.value
        : t === 'py' ? 'from datetime import datetime\ndatetime.strptime(' + JSON.stringify(inString.value) + ', ' + JSON.stringify(inFormat.value) + ')'
        : '';
      if (navigator.clipboard) {
        navigator.clipboard.writeText(text).then(function () {
          var prev = el.textContent; el.textContent = 'Copied!';
          setTimeout(function () { el.textContent = prev; }, 1200);
        });
      }
    });
  });

  paint();
  tick();
  setInterval(tick, 1000);
})();
