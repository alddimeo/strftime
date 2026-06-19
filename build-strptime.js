/*
 * build-strptime.js — prerenders the strptime.dev sister site into ./dist-strptime.
 *
 * Reuses core.js (the shared engine, incl. the parser) and styles.css verbatim.
 * Run: node build-strptime.js   (Cloudflare Pages: build `node build-strptime.js`, output dir: dist-strptime)
 */
const fs = require('fs');
const path = require('path');
const S = require('./core.js');

const SITE = {
  tool: 'strptime',
  fn: 'strptime()',
  origin: 'https://strptime.dev',
  tagline: 'Interactive Python strptime() parser & format reference',
  sibling: { name: 'strftime', origin: 'https://strftime.dev', verb: 'format' }
};

const DIST = path.join(__dirname, 'dist-strptime');

// Deterministic reference instant so prerendered examples match Python exactly:
// datetime(2026, 6, 18, 13, 45, 30) as a naive UTC wall clock.
const REF = new Date('2026-06-18T13:45:30Z');
const REF_CTX = S.buildContext(REF, { timeZone: 'UTC', locale: 'en-US', tzMode: 'naive' });

const PAIRS = [
  { slug: 'usa-date-time', label: 'USA date & time', s: '06/18/2026 01:45 PM', f: '%m/%d/%Y %I:%M %p',
    blurb: 'Parse a US-style date with a 12-hour clock and AM/PM into a datetime.' },
  { slug: 'usa-date', label: 'USA date', s: '06/18/2026', f: '%m/%d/%Y',
    blurb: 'Parse the month/day/year format used in the United States.' },
  { slug: 'iso-8601', label: 'ISO 8601', s: '2026-06-18T13:45:30', f: '%Y-%m-%dT%H:%M:%S',
    blurb: 'Parse the international standard timestamp used by APIs, logs, and databases.' },
  { slug: 'iso-date', label: 'ISO date', s: '2026-06-18', f: '%Y-%m-%d',
    blurb: 'Parse a plain calendar date, year-month-day, unambiguous worldwide.' },
  { slug: 'full-date', label: 'Full date', s: 'Thursday, June 18, 2026', f: '%A, %B %d, %Y',
    blurb: 'Parse a spelled-out date such as "Thursday, June 18, 2026".' },
  { slug: 'log-timestamp', label: 'Log timestamp', s: '2026-06-18 13:45:30', f: '%Y-%m-%d %H:%M:%S',
    blurb: 'Parse the space-separated timestamp written by Python’s logging module.' },
  { slug: 'day-mon-year', label: 'Day Mon Year', s: '18 Jun 2026', f: '%d %b %Y',
    blurb: 'Parse a day with an abbreviated month name, common in logs and the UK.' },
  { slug: 'time-only', label: 'Time only', s: '13:45:30', f: '%H:%M:%S',
    blurb: 'Parse a bare 24-hour clock time; the date defaults to 1900-01-01.' }
];

// Per-directive parse example inputs. Most come straight from the shared engine
// (so docs can never drift); a couple are overridden because the naive reference
// instant renders them empty (%z/%Z) or trivially (week directives are unsupported).
const SAMPLE_OVERRIDE = { '%z': '+0530', '%Z': 'UTC' };
function exampleOf(token) { return S.render(token, REF_CTX).output; }
function sampleFor(token) { return SAMPLE_OVERRIDE[token] || exampleOf(token); }

function directiveSlug(token) {
  if (token === '%%') return 'percent-literal';
  let t = token.slice(1);
  let nopad = false;
  if (t[0] === '-') { nopad = true; t = t.slice(1); }
  const caseWord = (t === t.toUpperCase() && t !== t.toLowerCase()) ? 'uppercase' : 'lowercase';
  return caseWord + '-' + t.toLowerCase() + (nopad ? '-no-pad' : '');
}

// The directives this tool can actually parse (mirrors the reference table filter).
function parsableDirectives() {
  return S.DIRECTIVES.filter(d => !/^Not used/.test(d.strp) && !SKIP_PARSE.has(d.token));
}

function fieldRows(f) {
  const rows = [['year', f.year], ['month', f.month], ['day', f.day],
    ['hour', f.hour], ['minute', f.minute], ['second', f.second]];
  if (f.micro) rows.push(['microsecond', f.micro]);
  return '<table class="ref-table"><tbody>' + rows.map(x =>
    `<tr><td class="ref-tok">${x[0]}</td><td class="ref-ex">${x[1]}</td></tr>`).join('') + '</tbody></table>';
}

function pyParse(s, f) {
  return `from datetime import datetime\ndatetime.strptime(${JSON.stringify(s)}, ${JSON.stringify(f)})`;
}

function esc(s) { return String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])); }
function attr(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

function repr(f) {
  const a = [f.year, f.month, f.day, f.hour, f.minute, f.second, f.micro];
  while (a.length > 3 && a[a.length - 1] === 0) a.pop();
  return 'datetime.datetime(' + a.join(', ') + ')';
}

function write(rel, html) {
  const full = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, html);
}

function layout(o) {
  const url = SITE.origin + o.canonical;
  const schema = o.schema ? '<script type="application/ld+json">' + JSON.stringify(o.schema) + '</script>' : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(o.title)}</title>
<meta name="description" content="${attr(o.desc)}" />
<link rel="canonical" href="${attr(url)}" />
<meta name="robots" content="index, follow" />
<meta property="og:type" content="website" />
<meta property="og:title" content="${attr(o.title)}" />
<meta property="og:description" content="${attr(o.desc)}" />
<meta property="og:url" content="${attr(url)}" />
<meta name="twitter:card" content="summary" />
<meta name="theme-color" content="#0f1115" />
<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
<link rel="stylesheet" href="/styles.css" />
<style>:root{--accent:#f59e0b;--accent-hover:#fbbf24;}</style>
${schema}
<!-- Analytics: enable Cloudflare Web Analytics (automatic) for this Pages project. -->
</head>
<body>
<header class="site-header"><div class="wrap-wide">
  <a class="brand" href="/">${SITE.tool}()</a>
  <nav class="nav">
    <a href="/docs/">Docs</a>
    <a href="/examples/">Examples</a>
    <a class="sibling" href="${SITE.sibling.origin}">${SITE.sibling.name}.dev &rarr;</a>
  </nav>
</div></header>

<main><div class="${o.wide ? 'wrap-wide' : 'wrap'}">
${o.main}
</div></main>

<div class="wrap"><aside class="ad-slot" data-ad hidden></aside></div>

<footer class="site-footer"><div class="wrap">
  <div class="cols">
    <div><strong>${SITE.tool}.dev</strong><br />${esc(SITE.tagline)}</div>
    <div><a href="/">Parser</a><br /><a href="/docs/">Docs</a><br /><a href="/examples/">Examples</a></div>
    <div><a href="${SITE.sibling.origin}">${SITE.sibling.name}.dev</a> &mdash; ${SITE.sibling.verb} dates the other way</div>
  </div>
  <p class="disclaim">Runs entirely in your browser. Month/weekday names come from your system (Intl/CLDR); a few locale directives (%c, %x, %X) and week-number directives are not supported for parsing here, matching how brittle they are in Python.</p>
</div></footer>

<script src="/core.js"></script>
<script src="/app.js"></script>
</body>
</html>`;
}

// Directives core.js's parser does not support (parseSpec returns null for these).
const SKIP_PARSE = new Set(['%G', '%U', '%W', '%V', '%c', '%x', '%X']);

function referenceTable(insertable) {
  let html = '';
  for (const group of S.GROUPS) {
    const rows = S.DIRECTIVES.filter(d => d.group === group && !/^Not used/.test(d.strp) && !SKIP_PARSE.has(d.token))
      .sort((a, b) => (b.common - a.common));
    if (!rows.length) continue;
    html += `<div class="ref-group"><h3>${esc(group)}</h3><table class="ref-table"><tbody>`;
    for (const d of rows) {
      let trAttrs, tok;
      if (insertable) {
        trAttrs = `class="ref-row" data-row-token="${attr(d.token)}" data-insert="${attr(d.token)}"`;
        tok = `<span class="ref-tokname">${esc(d.token)}</span>`;
      } else {
        const href = `/directives/${directiveSlug(d.token)}/`;
        trAttrs = `class="ref-row" data-href="${href}"`;
        tok = `<a href="${href}">${esc(d.token)}</a>`;
      }
      html += `<tr ${trAttrs}><td class="ref-tok">${tok}</td><td class="ref-desc">${esc(d.strp)}</td></tr>`;
    }
    html += '</tbody></table></div>';
  }
  return html;
}

function presetChips() {
  return '<div class="chips">' + PAIRS.map(p =>
    `<button type="button" class="chip" data-pair="${attr(p.s + '|||' + p.f)}">${esc(p.label)}<small>${esc(p.f)}</small></button>`
  ).join('') + '</div>';
}

function buildHome() {
  const def = PAIRS[0];
  const refNow = S.render('%Y-%m-%d %H:%M:%S', REF_CTX).output;
  const pyInitial = `datetime.strptime(${JSON.stringify(def.s)}, ${JSON.stringify(def.f)})`;

  const main = `
<h1 class="sr-only">Python ${SITE.fn} date parser and format reference</h1>

<div class="app">
  <section class="app-tool tool" aria-label="strptime parser">
    <div class="io-label">Date string
      <button class="copy" type="button" data-copy="string" style="margin-left:auto">Copy</button>
    </div>
    <div class="io-row"><div class="input-group">
      <input id="in-string" type="text" spellcheck="false" autocapitalize="off" autocomplete="off" value="${attr(def.s)}" aria-label="date string to parse" />
      <button type="button" id="clr-string" class="ig-btn" aria-label="Clear date string" title="Clear">&times;</button>
    </div></div>

    <div class="io-label" style="margin-top:14px">Format
      <button class="copy" type="button" data-copy="format" style="margin-left:auto">Copy</button>
    </div>
    <div class="io-row"><div class="input-group">
      <input id="in-format" type="text" spellcheck="false" autocapitalize="off" autocomplete="off" value="${attr(def.f)}" aria-label="strptime format string" />
      <button type="button" id="clr-format" class="ig-btn" aria-label="Clear format" title="Clear">&times;</button>
    </div></div>

    <div id="now-line">Reference time: ${esc(refNow)} (UTC, naive)</div>

    <div class="io-label" style="margin-top:14px">Python
      <button class="copy" type="button" data-copy="py" style="margin-left:auto">Copy code</button>
    </div>
    <pre class="py-code"><code><span class="py-imp">from datetime import datetime</span>
<span id="py-snippet">${esc(pyInitial)}</span></code></pre>

    <div class="io-label" style="margin-top:16px">Common formats</div>
    ${presetChips()}
  </section>

  <aside class="app-docs" aria-label="directive reference">
    <p class="app-docs-hint">Click any directive to insert it into the format.</p>
    ${referenceTable(true)}
  </aside>
</div>

<section class="below">
<h2>Frequently asked questions</h2>
<dl class="faq">
  <dt>What is Python's strptime?</dt>
  <dd><code>datetime.strptime(string, format)</code> parses a string into a <code>datetime</code> using the same directives as <code>strftime</code>. To go the other way (datetime &rarr; string), use <a href="${SITE.sibling.origin}">${SITE.sibling.name}.dev</a>.</dd>
  <dt>Why does my string fail to parse?</dt>
  <dd>strptime requires the whole string to match the format exactly — every literal character (dashes, slashes, spaces) must line up. A <code>ValueError</code> means the format and string disagree somewhere.</dd>
  <dt>What if a field is missing?</dt>
  <dd>Unspecified fields default to 1900-01-01 00:00:00, exactly like Python. Parse <code>%H:%M</code> and you'll get a date of 1900-01-01.</dd>
</dl>
</section>`;

  write('index.html', layout({
    title: 'strptime() — Python Date String Parser & Format Reference',
    desc: 'Interactive Python strptime() parser: paste a date string and a format, see the resulting datetime live, with copy-paste code and a reference for every directive.',
    canonical: '/',
    wide: true,
    main,
    schema: {
      '@context': 'https://schema.org', '@type': 'WebApplication', name: 'strptime.dev',
      applicationCategory: 'DeveloperApplication', operatingSystem: 'Any',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      description: 'Interactive Python strptime() date parser and directive reference.'
    }
  }));
}

function buildDocs() {
  const main = `
<div class="crumbs"><a href="/">Home</a> &rsaquo; Docs</div>
<h1>Python <code>strptime()</code> format directives</h1>
<p class="lede">Every directive <code>strptime</code> understands when parsing a string into a datetime, grouped by what it reads.</p>
<p><a class="btn" href="/">Open the live parser &rarr;</a></p>
${referenceTable(false)}
<div class="note">strptime uses the same directive table as <a href="${SITE.sibling.origin}">${SITE.sibling.name}</a>. Locale directives (%c, %x, %X) and week-number directives (%U, %W, %V, %G) are omitted here because they are unreliable for parsing.</div>`;
  write('docs/index.html', layout({
    title: 'Python strptime() directives — date parsing format reference',
    desc: 'A complete reference of Python strptime directives (%Y %m %d %H %M %S %B %b %p %z and more) for parsing date strings into datetime objects.',
    canonical: '/docs/',
    main
  }));
}

function buildDirectivePage(d) {
  const slug = directiveSlug(d.token);
  const sample = sampleFor(d.token);
  const r = S.parse(sample, d.token, { locale: 'en-US' });
  const result = r.ok ? repr(r.fields) : r.error;
  const related = parsableDirectives().filter(x => x.group === d.group && x.token !== d.token)
    .map(x => `<a class="card" href="/directives/${directiveSlug(x.token)}/"><span class="t">${esc(x.token)}</span><span class="d">${esc(x.strp).slice(0, 60)}</span></a>`).join('');
  const localeNote = /locale-dependent/i.test(d.strp)
    ? '<div class="note">The accepted names depend on the active locale; in Python that follows the process locale (<code>locale.setlocale</code>). This page and the <a href="/">parser</a> use C/English names.</div>'
    : '';

  const main = `
<div class="crumbs"><a href="/">Home</a> &rsaquo; <a href="/docs/">Docs</a> &rsaquo; ${esc(d.token)}</div>
<h1>Parsing <code>${esc(d.token)}</code> with Python <code>strptime()</code></h1>
<p class="lede">${esc(d.strp)}</p>
<div class="tool">
  <div class="io-label">Example — parse <code>${esc(sample)}</code> with <code>${esc(d.token)}</code></div>
  <div id="parse-output"${r.ok ? '' : ' class="bad"'}>${esc(result)}</div>
</div>
${localeNote}
<h2>In Python</h2>
<pre><code>${esc(pyParse(sample, d.token))}
# =&gt; ${esc(result)}</code></pre>

<p><a class="btn" href="/?s=${encodeURIComponent(sample)}&amp;f=${encodeURIComponent(d.token)}">Try <code>${esc(d.token)}</code> in the live parser &rarr;</a></p>

<h2>Formatting with strftime</h2>
<p>To produce <code>${esc(d.token)}</code> rather than read it, see <a href="${SITE.sibling.origin}/directives/${slug}/">${SITE.sibling.name}.dev</a>: ${esc(d.desc)}</p>

<h2>Other ${esc(d.group)} directives</h2>
<div class="cards">${related}</div>`;
  write(`directives/${slug}/index.html`, layout({
    title: `Python strptime ${d.token} — ${d.strp.replace(/\.$/, '')}`,
    desc: `What ${d.token} parses in Python strptime: ${d.strp} Worked example and copy-paste datetime code.`,
    canonical: `/directives/${slug}/`,
    main
  }));
}

function buildExamplesIndex() {
  const cards = PAIRS.map(p =>
    `<a class="card" href="/examples/${p.slug}/"><span class="t">${esc(p.label)}</span><span class="d">${esc(p.f)}</span></a>`).join('');
  const main = `
<div class="crumbs"><a href="/">Home</a> &rsaquo; Examples</div>
<h1>Python <code>strptime()</code> parsing examples</h1>
<p class="lede">Common date-string formats and the exact <code>strptime</code> format that parses each one. Click any example for the code and a field-by-field breakdown.</p>
<div class="cards">${cards}</div>`;
  write('examples/index.html', layout({
    title: 'Python strptime examples — parse common date string formats',
    desc: 'Ready-made Python strptime format strings for ISO 8601, US dates, log timestamps, and more — each with a worked example and copy-paste code.',
    canonical: '/examples/',
    main
  }));
}

function buildExamplePage(p) {
  const r = S.parse(p.s, p.f, { locale: 'en-US' });
  const result = r.ok ? repr(r.fields) : r.error;
  const segs = S.tokenize(p.f).filter(s => s.type === 'directive' && S.DIRECTIVE_MAP[s.token]);
  const breakdown = segs.map(s => {
    const d = S.DIRECTIVE_MAP[s.token];
    const slug = directiveSlug(s.token);
    return `<tr><td class="ref-tok"><a href="/directives/${slug}/">${esc(s.token)}</a></td><td class="ref-desc">${esc(d.strp)}</td></tr>`;
  }).join('');
  const related = PAIRS.filter(x => x.slug !== p.slug).slice(0, 4)
    .map(x => `<a class="card" href="/examples/${x.slug}/"><span class="t">${esc(x.label)}</span><span class="d">${esc(x.f)}</span></a>`).join('');

  const main = `
<div class="crumbs"><a href="/">Home</a> &rsaquo; <a href="/examples/">Examples</a> &rsaquo; ${esc(p.label)}</div>
<h1>Parse ${esc(p.label)} in Python <code>strptime()</code></h1>
<p class="lede">${esc(p.blurb)}</p>
<div class="tool">
  <div class="io-label">Date string</div>
  <div id="parse-output" style="color:var(--text)">${esc(p.s)}</div>
  <div class="io-label" style="margin-top:14px">Format</div>
  <div id="parse-output" style="color:var(--text)">${esc(p.f)}</div>
  <div class="io-label" style="margin-top:14px">Result</div>
  <div id="parse-output"${r.ok ? '' : ' class="bad"'}>${esc(result)}</div>
  ${r.ok ? fieldRows(r.fields) : ''}
</div>
<p><a class="btn" href="/?s=${encodeURIComponent(p.s)}&amp;f=${encodeURIComponent(p.f)}">Edit this in the live parser &rarr;</a></p>

<h2>In Python</h2>
<pre><code>${esc(pyParse(p.s, p.f))}
# =&gt; ${esc(result)}</code></pre>

<h2>Directives used</h2>
<table class="ref-table"><tbody>${breakdown}</tbody></table>

<h2>Related formats</h2>
<div class="cards">${related}</div>`;
  write(`examples/${p.slug}/index.html`, layout({
    title: `Parse ${p.label} in Python strptime — ${p.f}`,
    desc: `How to parse ${p.label} strings in Python with strptime using ${p.f}. Worked example, resulting datetime, and a directive breakdown.`,
    canonical: `/examples/${p.slug}/`,
    main
  }));
}

function buildSitemapAndRobots() {
  const urls = ['/', '/docs/', '/examples/']
    .concat(PAIRS.map(p => `/examples/${p.slug}/`))
    .concat(parsableDirectives().map(d => `/directives/${directiveSlug(d.token)}/`));
  const today = new Date().toISOString().slice(0, 10);
  write('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map(u => `  <url><loc>${SITE.origin}${u}</loc><lastmod>${today}</lastmod></url>`).join('\n') + '\n</urlset>\n');
  write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE.origin}/sitemap.xml\n`);
}

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
fs.copyFileSync(path.join(__dirname, 'core.js'), path.join(DIST, 'core.js'));
fs.copyFileSync(path.join(__dirname, 'styles.css'), path.join(DIST, 'styles.css'));
fs.copyFileSync(path.join(__dirname, 'favicon.svg'), path.join(DIST, 'favicon.svg'));
fs.copyFileSync(path.join(__dirname, 'app-strptime.js'), path.join(DIST, 'app.js'));

buildHome();
buildDocs();
buildExamplesIndex();
PAIRS.forEach(buildExamplePage);
parsableDirectives().forEach(buildDirectivePage);
buildSitemapAndRobots();

const count = 3 + PAIRS.length + parsableDirectives().length;
console.log(`Built strptime.dev (${count} pages + sitemap + robots) into ./dist-strptime`);
