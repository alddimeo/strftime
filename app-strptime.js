/*
 * app-strptime.js — browser hydration for the strptime.dev parser.
 * Deployed as /app.js on strptime.dev. Uses the shared core.js parser.
 */
(function () {
  if (typeof STRFTIME === 'undefined') return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var inString = $('#in-string');
  var inFormat = $('#in-format');
  if (!inString || !inFormat) return;

  var out = $('#parse-output');
  var fieldsBox = $('#fields');
  var pySnip = $('#py-snippet');
  var ctlLocale = $('#ctl-locale');

  var params = new URLSearchParams(location.search);
  if (params.has('s')) inString.value = params.get('s');
  if (params.has('f')) inFormat.value = params.get('f');

  function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }
  function locale() { return ctlLocale ? ctlLocale.value : 'en-US'; }

  function repr(f) {
    var a = [f.year, f.month, f.day, f.hour, f.minute, f.second, f.micro];
    while (a.length > 3 && a[a.length - 1] === 0) a.pop();
    return 'datetime.datetime(' + a.join(', ') + ')';
  }
  function pad(n, w) { return String(n).padStart(w || 2, '0'); }

  function paint() {
    var r = STRFTIME.parse(inString.value, inFormat.value, { locale: locale() });
    if (pySnip) pySnip.textContent = 'datetime.strptime(' + JSON.stringify(inString.value) + ', ' + JSON.stringify(inFormat.value) + ')';

    if (r.ok) {
      out.className = '';
      out.textContent = repr(r.fields);
      var f = r.fields;
      var iso = pad(f.year, 4) + '-' + pad(f.month) + '-' + pad(f.day) + ' ' + pad(f.hour) + ':' + pad(f.minute) + ':' + pad(f.second);
      var rows = [['year', f.year], ['month', f.month], ['day', f.day], ['hour', f.hour], ['minute', f.minute], ['second', f.second]];
      if (f.micro) rows.push(['microsecond', f.micro]);
      fieldsBox.innerHTML = '<table class="ref-table"><tbody>' +
        rows.map(function (x) { return '<tr><td class="ref-tok">' + x[0] + '</td><td class="ref-ex">' + x[1] + '</td></tr>'; }).join('') +
        '</tbody></table><p class="app-docs-hint" style="margin-top:8px">ISO form: ' + esc(iso) + '</p>';
    } else {
      out.className = 'bad';
      out.textContent = r.error;
      fieldsBox.innerHTML = '';
    }
  }

  function syncUrl() {
    var p = new URLSearchParams();
    p.set('s', inString.value);
    p.set('f', inFormat.value);
    history.replaceState(null, '', location.pathname + '?' + p.toString());
  }
  function onChange() { paint(); syncUrl(); }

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
  if (ctlLocale) ctlLocale.addEventListener('change', paint);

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
        : t === 'result' ? (out ? out.textContent : '')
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
})();
