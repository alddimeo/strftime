/*
 * app.js — browser-only hydration for the live tool.
 *
 * Every page ships fully-rendered HTML from the build step, so it is readable
 * instantly. This script makes the tool page live:
 *   - a ticking clock and real-time formatting (+ live Python snippet)
 *   - click a directive in the format box to highlight its row in the docs
 *   - clickable docs rows insert directives; a clear button empties the input
 * On content pages (no #fmt-input) it only wires whole-row navigation.
 */
(function () {
  if (typeof STRFTIME === 'undefined') return;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var input = $('#fmt-input');

  // Whole-row navigation on the Docs page — runs even without the tester.
  $$('[data-href]').forEach(function (row) {
    row.addEventListener('click', function () { location.href = row.getAttribute('data-href'); });
  });

  if (!input) return; // content page, nothing else to hydrate

  var output = $('#fmt-output');
  var pySnip = $('#py-snippet');
  var nowLine = $('#now-line');
  var clearBtn = $('#fmt-clear');
  var ctlMode = $('#ctl-tzmode');
  var ctlZone = $('#ctl-zone');

  // Initial format: ?fmt= wins, else whatever the prerender shipped.
  var params = new URLSearchParams(location.search);
  if (params.has('fmt')) input.value = params.get('fmt');

  // Default the zone picker to the visitor's local zone.
  var localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (ctlZone && localZone) {
    var present = $$('option', ctlZone).some(function (o) { return o.value === localZone; });
    if (!present) {
      var opt = document.createElement('option');
      opt.value = localZone;
      opt.textContent = localZone + ' (local)';
      ctlZone.insertBefore(opt, ctlZone.firstChild);
    }
    ctlZone.value = localZone;
  }

  function esc(s) {
    return String(s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; });
  }
  function opts() {
    return {
      timeZone: ctlZone ? ctlZone.value : localZone,
      locale: 'en-US',
      tzMode: ctlMode ? ctlMode.value : 'aware'
    };
  }

  function paint() {
    var o = opts();
    var ctx = STRFTIME.buildContext(new Date(), o);
    if (output) output.textContent = STRFTIME.render(input.value, ctx).output;
    if (pySnip) pySnip.textContent = 'datetime.now().strftime(' + JSON.stringify(input.value) + ')';
    if (nowLine) {
      nowLine.textContent = 'Reference time: ' +
        STRFTIME.render('%Y-%m-%d %H:%M:%S', ctx).output +
        ' (' + o.timeZone + (o.tzMode === 'naive' ? ', naive' : '') + ')';
    }
    $$('[data-live-token]').forEach(function (el) {
      el.textContent = STRFTIME.render(el.getAttribute('data-live-token'), ctx).output;
    });
  }

  function syncUrl() {
    var p = new URLSearchParams();
    p.set('fmt', input.value);
    history.replaceState(null, '', location.pathname + '?' + p.toString());
  }

  /* ---------- click a directive in the box -> highlight its docs row ---------- */

  function tokenAtCaret() {
    var caret = input.selectionStart;
    if (caret == null) return null;
    var pos = 0, token = null;
    STRFTIME.tokenize(input.value).forEach(function (seg) {
      var len = seg.raw.length;
      if (seg.type === 'directive' && caret > pos && caret <= pos + len) token = seg.token;
      pos += len;
    });
    return token;
  }

  // True when .app is stacked single-column (see styles.css @media max-width:900px).
  // In that layout the docs table sits far below the input, so scrolling the
  // highlighted row into view would yank the viewport off the format box.
  var stacked = window.matchMedia('(max-width: 900px)');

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

  function insertAtCaret(token) {
    var start = input.selectionStart != null ? input.selectionStart : input.value.length;
    var end = input.selectionEnd != null ? input.selectionEnd : input.value.length;
    input.value = input.value.slice(0, start) + token + input.value.slice(end);
    var pos = start + token.length;
    input.focus();
    input.setSelectionRange(pos, pos);
    onChange();
  }

  function onChange() { paint(); syncUrl(); highlightDocs(); }

  /* ---------- events ---------- */

  input.addEventListener('input', onChange);
  input.addEventListener('click', highlightDocs);
  input.addEventListener('keyup', function (e) {
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].indexOf(e.key) >= 0) highlightDocs();
  });

  if (clearBtn) {
    clearBtn.addEventListener('click', function () { input.value = ''; input.focus(); onChange(); });
  }

  [ctlMode, ctlZone].forEach(function (el) { if (el) el.addEventListener('change', paint); });

  $$('[data-insert]').forEach(function (el) {
    el.addEventListener('click', function (e) { e.preventDefault(); insertAtCaret(el.getAttribute('data-insert')); });
  });
  $$('[data-fmt]').forEach(function (el) {
    el.addEventListener('click', function (e) { e.preventDefault(); input.value = el.getAttribute('data-fmt'); onChange(); });
  });
  $$('[data-copy]').forEach(function (el) {
    el.addEventListener('click', function () {
      var target = el.getAttribute('data-copy');
      var text = target === 'fmt' ? input.value
        : target === 'py' ? 'from datetime import datetime\ndatetime.now().strftime(' + JSON.stringify(input.value) + ')'
        : (output ? output.textContent : '');
      if (navigator.clipboard) {
        navigator.clipboard.writeText(text).then(function () {
          var prev = el.textContent;
          el.textContent = 'Copied!';
          setTimeout(function () { el.textContent = prev; }, 1200);
        });
      }
    });
  });

  paint();
  setInterval(paint, 1000);
})();
