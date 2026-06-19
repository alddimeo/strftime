/*
 * core.js — shared strftime engine + directive metadata.
 *
 * Runs in BOTH environments with no changes:
 *   - the browser (app.js hydrates the live tool with it)
 *   - Node (build.js prerenders every page with it)
 * so the formatted output is guaranteed identical in docs and in the live tool.
 *
 * No DOM, no Node APIs — only ECMA-402 (Intl), which both environments ship.
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.STRFTIME = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- small helpers ---------- */

  function pad(n, w) { return String(n).padStart(w || 2, '0'); }

  function h12(ctx) { var h = ctx.p.hour % 12; return h === 0 ? 12 : h; }

  // Calendar fields of an absolute instant, as seen in a given IANA time zone.
  function zonedParts(date, timeZone) {
    var f = new Intl.DateTimeFormat('en-US', {
      timeZone: timeZone, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
    var o = {};
    f.formatToParts(date).forEach(function (part) {
      if (part.type !== 'literal') o[part.type] = part.value;
    });
    return {
      year: +o.year, month: +o.month, day: +o.day,
      hour: +o.hour, minute: +o.minute, second: +o.second
    };
  }

  // A localized name (weekday/month/etc.) for the zoned instant.
  function intlName(ctx, opts) {
    opts.timeZone = ctx.timeZone;
    return new Intl.DateTimeFormat(ctx.locale, opts).format(ctx.date);
  }

  function dayPeriod(ctx) {
    var parts = new Intl.DateTimeFormat(ctx.locale, {
      timeZone: ctx.timeZone, hour: 'numeric', hour12: true
    }).formatToParts(ctx.date);
    var dp = parts.find(function (p) { return p.type === 'dayPeriod'; });
    return dp ? dp.value : (ctx.p.hour < 12 ? 'AM' : 'PM');
  }

  function utcOffset(date, timeZone) {
    var parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timeZone, timeZoneName: 'longOffset'
    }).formatToParts(date);
    var tzp = parts.find(function (p) { return p.type === 'timeZoneName'; });
    var s = tzp ? tzp.value : 'GMT';
    var m = s.match(/GMT([+-])(\d{1,2})(?::?(\d{2}))?/);
    if (!m) return '+0000';
    return m[1] + m[2].padStart(2, '0') + (m[3] || '00');
  }

  function tzShortName(date, timeZone) {
    var parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timeZone, timeZoneName: 'short'
    }).formatToParts(date);
    var tzp = parts.find(function (p) { return p.type === 'timeZoneName'; });
    return tzp ? tzp.value : '';
  }

  function dayOfYear(y, m, d) {
    return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 86400000) + 1;
  }

  // ISO-8601 week number + week-year (Python %V / %G).
  function isoWeek(y, m, d) {
    var date = new Date(Date.UTC(y, m - 1, d));
    var day = (date.getUTCDay() + 6) % 7;        // Mon=0
    date.setUTCDate(date.getUTCDate() - day + 3); // Thursday of this week
    var ft = new Date(Date.UTC(date.getUTCFullYear(), 0, 4));
    var ftDay = (ft.getUTCDay() + 6) % 7;
    ft.setUTCDate(ft.getUTCDate() - ftDay + 3);
    var week = 1 + Math.round((date.getTime() - ft.getTime()) / (7 * 86400000));
    return { week: week, year: date.getUTCFullYear() };
  }

  /* ---------- context the directive functions read from ---------- */

  function buildContext(date, opts) {
    opts = opts || {};
    var timeZone = opts.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone;
    var locale = opts.locale || 'en-US';
    var tzMode = opts.tzMode || 'aware';

    var p = zonedParts(date, timeZone);
    var wSun = new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay(); // 0=Sun
    var wMon = (wSun + 6) % 7;
    var doy = dayOfYear(p.year, p.month, p.day);

    return {
      date: date, timeZone: timeZone, locale: locale, tzMode: tzMode,
      p: p,
      ms: date.getUTCMilliseconds(),
      wSun: wSun,
      isoWd: wSun === 0 ? 7 : wSun,
      doy: doy,
      iso: isoWeek(p.year, p.month, p.day),
      U: Math.floor((doy + 6 - wSun) / 7),
      W: Math.floor((doy + 6 - wMon) / 7),
      offset: tzMode === 'naive' ? '' : utcOffset(date, timeZone),
      tzName: tzMode === 'naive' ? '' : tzShortName(date, timeZone)
    };
  }

  /* ---------- the directive table (single source of truth) ---------- */

  function D(token, group, common, platform, desc, strp, fn) {
    return { token: token, group: group, common: common, platform: platform, desc: desc, strp: strp, fn: fn };
  }

  var DIRECTIVES = [
    // Year
    D('%Y', 'Year', true, false, 'Year with century as a decimal number.', 'Parses a 4-digit year (e.g. 2026).', function (c) { return pad(c.p.year, 4); }),
    D('%y', 'Year', true, false, 'Year without century, zero-padded (00–99).', 'Parses a 2-digit year; 69–99 → 1969–1999, 00–68 → 2000–2068.', function (c) { return pad(c.p.year % 100, 2); }),
    D('%-y', 'Year', false, true, 'Year without century, no leading zero. Platform-specific (Linux/macOS).', 'Not used for parsing.', function (c) { return String(c.p.year % 100); }),
    D('%G', 'Year', false, false, 'ISO 8601 week-based year. Use with %V and %u, never with %Y.', 'Parses an ISO 8601 year; requires %V and %u to resolve a date.', function (c) { return pad(c.iso.year, 4); }),

    // Month
    D('%m', 'Month', true, false, 'Month as a zero-padded number (01–12).', 'Parses a 1- or 2-digit month.', function (c) { return pad(c.p.month); }),
    D('%-m', 'Month', false, true, 'Month with no leading zero. Platform-specific (Linux/macOS).', 'Not used for parsing.', function (c) { return String(c.p.month); }),
    D('%B', 'Month', true, false, "Full month name in the current locale.", 'Parses a full month name (locale-dependent).', function (c) { return intlName(c, { month: 'long' }); }),
    D('%b', 'Month', true, false, 'Abbreviated month name in the current locale.', 'Parses an abbreviated month name (locale-dependent).', function (c) { return intlName(c, { month: 'short' }); }),
    D('%h', 'Month', false, false, 'Equivalent to %b (abbreviated month name).', 'Same as %b.', function (c) { return intlName(c, { month: 'short' }); }),

    // Day
    D('%d', 'Day', true, false, 'Day of the month, zero-padded (01–31).', 'Parses a 1- or 2-digit day of month.', function (c) { return pad(c.p.day); }),
    D('%-d', 'Day', false, true, 'Day of the month with no leading zero. Platform-specific (Linux/macOS).', 'Not used for parsing.', function (c) { return String(c.p.day); }),
    D('%j', 'Day', false, false, 'Day of the year, zero-padded (001–366).', 'Parses a 1–3 digit day of year.', function (c) { return pad(c.doy, 3); }),
    D('%-j', 'Day', false, true, 'Day of the year with no leading zero. Platform-specific (Linux/macOS).', 'Not used for parsing.', function (c) { return String(c.doy); }),

    // Weekday
    D('%A', 'Weekday', true, false, 'Full weekday name in the current locale.', 'Parses a full weekday name (locale-dependent).', function (c) { return intlName(c, { weekday: 'long' }); }),
    D('%a', 'Weekday', true, false, 'Abbreviated weekday name in the current locale.', 'Parses an abbreviated weekday name (locale-dependent).', function (c) { return intlName(c, { weekday: 'short' }); }),
    D('%w', 'Weekday', false, false, 'Weekday as a decimal number, 0=Sunday … 6=Saturday.', 'Parses a weekday number 0–6 (Sunday is 0).', function (c) { return String(c.wSun); }),
    D('%u', 'Weekday', false, false, 'Weekday as a decimal number, 1=Monday … 7=Sunday (ISO 8601).', 'Parses an ISO weekday 1–7 (Monday is 1).', function (c) { return String(c.isoWd); }),

    // Time
    D('%H', 'Time', true, false, 'Hour (24-hour clock), zero-padded (00–23).', 'Parses a 24-hour hour, 00–23.', function (c) { return pad(c.p.hour); }),
    D('%-H', 'Time', false, true, '24-hour hour with no leading zero. Platform-specific (Linux/macOS).', 'Not used for parsing.', function (c) { return String(c.p.hour); }),
    D('%I', 'Time', true, false, 'Hour (12-hour clock), zero-padded (01–12).', 'Parses a 12-hour hour; combine with %p.', function (c) { return pad(h12(c)); }),
    D('%-I', 'Time', false, true, '12-hour hour with no leading zero. Platform-specific (Linux/macOS).', 'Not used for parsing.', function (c) { return String(h12(c)); }),
    D('%p', 'Time', true, false, 'Locale’s equivalent of AM or PM.', 'Parses AM/PM; affects how %I is interpreted.', function (c) { return dayPeriod(c); }),
    D('%M', 'Time', true, false, 'Minute, zero-padded (00–59).', 'Parses a 1- or 2-digit minute.', function (c) { return pad(c.p.minute); }),
    D('%-M', 'Time', false, true, 'Minute with no leading zero. Platform-specific (Linux/macOS).', 'Not used for parsing.', function (c) { return String(c.p.minute); }),
    D('%S', 'Time', true, false, 'Second, zero-padded (00–59; up to 61 historically for leap seconds).', 'Parses a 1- or 2-digit second.', function (c) { return pad(c.p.second); }),
    D('%-S', 'Time', false, true, 'Second with no leading zero. Platform-specific (Linux/macOS).', 'Not used for parsing.', function (c) { return String(c.p.second); }),
    D('%f', 'Time', false, false, 'Microsecond as a decimal number, zero-padded to 6 digits (000000–999999).', 'Parses 1–6 fractional digits, right-padded to microseconds.', function (c) { return pad(c.ms * 1000, 6); }),

    // Time zone
    D('%z', 'Time zone', true, false, 'UTC offset as ±HHMM (empty if the datetime is naive).', 'Parses a UTC offset like +0530; produces an aware datetime.', function (c) { return c.offset; }),
    D('%Z', 'Time zone', true, false, 'Time zone name or abbreviation (empty if the datetime is naive).', 'Parses a time zone name (limited support in Python).', function (c) { return c.tzName; }),

    // Week & ISO
    D('%U', 'Week & ISO', false, false, 'Week of the year, Sunday as the first day (00–53). Days before the first Sunday are week 0.', 'Parses a week number; needs a weekday to resolve a date.', function (c) { return pad(c.U); }),
    D('%W', 'Week & ISO', false, false, 'Week of the year, Monday as the first day (00–53). Days before the first Monday are week 0.', 'Parses a week number; needs a weekday to resolve a date.', function (c) { return pad(c.W); }),
    D('%V', 'Week & ISO', false, false, 'ISO 8601 week number (01–53). Use with %G and %u.', 'Parses an ISO week; requires %G and %u.', function (c) { return pad(c.iso.week); }),

    // Locale
    D('%c', 'Locale', false, false, 'Locale’s appropriate date and time representation.', 'Parsing depends on the locale; brittle, avoid.', function (c) { return intlName(c, { dateStyle: 'medium', timeStyle: 'medium' }); }),
    D('%x', 'Locale', false, false, 'Locale’s appropriate date representation.', 'Parsing depends on the locale; brittle, avoid.', function (c) { return intlName(c, { dateStyle: 'short' }); }),
    D('%X', 'Locale', false, false, 'Locale’s appropriate time representation.', 'Parsing depends on the locale; brittle, avoid.', function (c) { return intlName(c, { timeStyle: 'medium' }); }),

    // Literal
    D('%%', 'Literal', false, false, 'A literal “%” character.', 'Matches a literal “%”.', function () { return '%'; })
  ];

  var DIRECTIVE_MAP = {};
  DIRECTIVES.forEach(function (d) { DIRECTIVE_MAP[d.token] = d; });

  var GROUPS = ['Year', 'Month', 'Day', 'Weekday', 'Time', 'Time zone', 'Week & ISO', 'Locale', 'Literal'];

  /* ---------- tokenizer + renderer ---------- */

  function tokenize(fmt) {
    var out = [];
    var buf = '';
    for (var i = 0; i < fmt.length; i++) {
      var ch = fmt[i];
      if (ch !== '%') { buf += ch; continue; }
      if (buf) { out.push({ type: 'literal', raw: buf }); buf = ''; }
      if (fmt[i + 1] === '%') { out.push({ type: 'directive', token: '%%', raw: '%%' }); i++; continue; }
      var j = i + 1, dash = '';
      if (fmt[j] === '-') { dash = '-'; j++; }
      var letter = fmt[j];
      if (letter && /[A-Za-z]/.test(letter)) {
        var token = '%' + dash + letter;
        out.push({ type: DIRECTIVE_MAP[token] ? 'directive' : 'error', token: token, raw: token });
        i = j;
      } else {
        out.push({ type: 'error', token: '%', raw: '%' });
      }
    }
    if (buf) out.push({ type: 'literal', raw: buf });
    return out;
  }

  function render(fmt, ctx) {
    var segments = tokenize(fmt).map(function (seg) {
      if (seg.type === 'literal') { seg.value = seg.raw; return seg; }
      if (seg.type === 'directive') {
        seg.meta = DIRECTIVE_MAP[seg.token];
        seg.value = seg.meta ? seg.meta.fn(ctx) : seg.raw;
        return seg;
      }
      seg.value = seg.raw; // unknown sequence: echo it, flagged as error
      return seg;
    });
    return {
      output: segments.map(function (s) { return s.value; }).join(''),
      segments: segments
    };
  }

  /* ---------- reference data shared by tool + build ---------- */

  var LOCALES = [
    { id: 'en-US', label: 'C / English (default)' },
    { id: 'en-GB', label: 'English (UK)' },
    { id: 'fr-FR', label: 'French' },
    { id: 'de-DE', label: 'German' },
    { id: 'es-ES', label: 'Spanish' },
    { id: 'it-IT', label: 'Italian' },
    { id: 'pt-BR', label: 'Portuguese (Brazil)' },
    { id: 'nl-NL', label: 'Dutch' },
    { id: 'sv-SE', label: 'Swedish' },
    { id: 'pl-PL', label: 'Polish' },
    { id: 'ru-RU', label: 'Russian' },
    { id: 'ja-JP', label: 'Japanese' },
    { id: 'ko-KR', label: 'Korean' },
    { id: 'zh-CN', label: 'Chinese (Simplified)' }
  ];

  var TIMEZONES = [
    'UTC', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles',
    'America/Sao_Paulo', 'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Europe/Moscow',
    'Asia/Kolkata', 'Asia/Shanghai', 'Asia/Tokyo', 'Australia/Sydney'
  ];

  var PRESETS = [
    { slug: 'usa-date', label: 'USA date', fmt: '%m/%d/%Y', blurb: 'The month/day/year format used in the United States.' },
    { slug: 'usa-date-time', label: 'USA date & time', fmt: '%m/%d/%Y %I:%M %p', blurb: 'US-style date with a 12-hour clock time and AM/PM.' },
    { slug: 'iso-8601', label: 'ISO 8601', fmt: '%Y-%m-%dT%H:%M:%S%z', blurb: 'The international standard timestamp used by APIs, logs, and databases.' },
    { slug: 'date-only', label: 'ISO date', fmt: '%Y-%m-%d', blurb: 'A plain calendar date, year-month-day, unambiguous worldwide.' },
    { slug: '12-hour-time', label: '12-hour time', fmt: '%I:%M %p', blurb: 'A human-friendly clock time with AM/PM.' },
    { slug: 'full-date', label: 'Full date', fmt: '%A, %B %d, %Y', blurb: 'A spelled-out date such as “Thursday, June 18, 2026”.' },
    { slug: 'log-timestamp', label: 'Log timestamp', fmt: '%Y-%m-%d %H:%M:%S,%f', blurb: 'The default timestamp format used by Python’s logging module.' },
    { slug: 'rfc-2822', label: 'RFC 2822', fmt: '%a, %d %b %Y %H:%M:%S %z', blurb: 'The date format used in email headers and many HTTP contexts.' },
    { slug: 'filename-safe', label: 'Filename-safe', fmt: '%Y%m%d_%H%M%S', blurb: 'A compact timestamp with no characters that break filenames.' }
  ];

  /* ---------- strptime parser (used by the strptime.dev sibling) ---------- */

  function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function localeNames(locale, opt, start, count, base) {
    var f = new Intl.DateTimeFormat(locale, opt);
    var a = [];
    for (var i = 0; i < count; i++) a.push(f.format(new Date(Date.UTC(2021, base.m, base.d + (start + i)))));
    return a;
  }
  function monthNames(locale, style) {
    var f = new Intl.DateTimeFormat(locale, { month: style, timeZone: 'UTC' }), a = [];
    for (var m = 0; m < 12; m++) a.push(f.format(new Date(Date.UTC(2021, m, 2))));
    return a;
  }
  function weekdayNames(locale, style) {
    // 2021-01-03 is a Sunday, so index 0 = Sunday (matches %w).
    var f = new Intl.DateTimeFormat(locale, { weekday: style, timeZone: 'UTC' }), a = [];
    for (var d = 3; d < 10; d++) a.push(f.format(new Date(Date.UTC(2021, 0, d))));
    return a;
  }

  function nameSpec(names, kind) {
    var sorted = names.map(function (n, i) { return [n, i]; }).sort(function (a, b) { return b[0].length - a[0].length; });
    return {
      re: '(' + sorted.map(function (x) { return escapeRe(x[0]); }).join('|') + ')',
      apply: function (f, e, v) {
        var lv = v.toLowerCase();
        for (var k = 0; k < names.length; k++) {
          if (names[k].toLowerCase() === lv) { if (kind === 'month') f.month = k + 1; else e.weekday = k; return; }
        }
      }
    };
  }

  function parseSpec(token, months, weekdays) {
    var t = token.replace('-', ''); // %-d parses like %d
    switch (t) {
      case '%Y': return { re: '(\\d{1,4})', apply: function (f, e, v) { f.year = +v; } };
      case '%y': return { re: '(\\d{2})', apply: function (f, e, v) { var n = +v; f.year = n <= 68 ? 2000 + n : 1900 + n; } };
      case '%m': return { re: '(\\d{1,2})', apply: function (f, e, v) { f.month = +v; } };
      case '%d': return { re: '(\\d{1,2})', apply: function (f, e, v) { f.day = +v; } };
      case '%H': return { re: '(\\d{1,2})', apply: function (f, e, v) { f.hour = +v; } };
      case '%I': return { re: '(\\d{1,2})', apply: function (f, e, v) { e.hour12 = +v; } };
      case '%M': return { re: '(\\d{1,2})', apply: function (f, e, v) { f.minute = +v; } };
      case '%S': return { re: '(\\d{1,2})', apply: function (f, e, v) { f.second = +v; } };
      case '%f': return { re: '(\\d{1,6})', apply: function (f, e, v) { f.micro = +(v + '000000').slice(0, 6); } };
      case '%j': return { re: '(\\d{1,3})', apply: function (f, e, v) { e.doy = +v; } };
      case '%p': return { re: '([AaPp][Mm])', apply: function (f, e, v) { e.ampm = v.toUpperCase(); } };
      case '%w': return { re: '([0-6])', apply: function (f, e, v) { e.weekday = +v; } };
      case '%u': return { re: '([1-7])', apply: function (f, e, v) { e.weekday = (+v) % 7; } };
      case '%z': return { re: '([+-]\\d{2}:?\\d{2}|Z)', apply: function (f, e, v) { e.tz = v; } };
      case '%Z': return { re: '([A-Za-z]+)', apply: function (f, e, v) { e.tzname = v; } };
      case '%B': return nameSpec(months.long, 'month');
      case '%b': case '%h': return nameSpec(months.short, 'month');
      case '%A': return nameSpec(weekdays.long, 'weekday');
      case '%a': return nameSpec(weekdays.short, 'weekday');
      case '%%': return { re: '%' }; // literal, no capture
      default: return null; // %U %W %V %G %c %x %X — not supported for parsing here
    }
  }

  function validate(f) {
    if (f.month < 1 || f.month > 12) return 'unconverted month is out of range (1–12)';
    var dim = new Date(Date.UTC(f.year, f.month, 0)).getUTCDate();
    if (f.day < 1 || f.day > dim) return 'day is out of range for the month';
    if (f.hour > 23) return 'hour is out of range (0–23)';
    if (f.minute > 59) return 'minute is out of range (0–59)';
    if (f.second > 61) return 'second is out of range (0–61)';
    return null;
  }

  function parse(input, fmt, opts) {
    opts = opts || {};
    var locale = opts.locale || 'en-US';
    var months = { long: monthNames(locale, 'long'), short: monthNames(locale, 'short') };
    var weekdays = { long: weekdayNames(locale, 'long'), short: weekdayNames(locale, 'short') };

    var reStr = '^', handlers = [], unsupported = null;
    tokenize(fmt).forEach(function (s) {
      if (s.type === 'literal' || s.type === 'error') { reStr += escapeRe(s.raw); return; }
      var spec = parseSpec(s.token, months, weekdays);
      if (!spec) { unsupported = s.token; return; }
      reStr += spec.re;
      if (spec.apply) handlers.push(spec.apply);
    });
    reStr += '$';

    if (unsupported) return { ok: false, error: 'Directive ' + unsupported + ' is not supported for parsing.', regex: reStr };

    var m;
    try { m = new RegExp(reStr, 'i').exec(input); }
    catch (err) { return { ok: false, error: 'Invalid format', regex: reStr }; }
    if (!m) return { ok: false, error: "time data '" + input + "' does not match format '" + fmt + "'", regex: reStr };

    var fields = { year: 1900, month: 1, day: 1, hour: 0, minute: 0, second: 0, micro: 0 };
    var extra = {};
    for (var i = 0; i < handlers.length; i++) handlers[i](fields, extra, m[i + 1]);

    if (extra.hour12 != null) { var h = extra.hour12 % 12; if (extra.ampm === 'PM') h += 12; fields.hour = h; }
    if (extra.doy != null) { var d = new Date(Date.UTC(fields.year, 0, 1)); d.setUTCDate(extra.doy); fields.month = d.getUTCMonth() + 1; fields.day = d.getUTCDate(); }

    var err = validate(fields);
    if (err) return { ok: false, error: err, regex: reStr };
    return { ok: true, fields: fields, extra: extra, regex: reStr };
  }

  return {
    DIRECTIVES: DIRECTIVES,
    DIRECTIVE_MAP: DIRECTIVE_MAP,
    GROUPS: GROUPS,
    LOCALES: LOCALES,
    TIMEZONES: TIMEZONES,
    PRESETS: PRESETS,
    buildContext: buildContext,
    tokenize: tokenize,
    render: render,
    parse: parse
  };
});
